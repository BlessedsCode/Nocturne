const assert = require('node:assert/strict');
const test = require('node:test');
const {setupContentFilters} = require('../src/main/content-filters');

const youtubeURL = 'https://www.youtube.com/watch?v=aaaaaaaaaaa';
const previousURL = 'https://example.com/';

function setup() {
  const session = {};
  const senderFrame = {url: youtubeURL};
  const sender = {
    id: 7,
    session,
    mainFrame: senderFrame,
    getURL: () => previousURL,
    isDestroyed: () => false
  };
  const event = {sender, senderFrame};
  const tabs = new Map([
    [1, {view: {get webContents() { throw Error('Object has been destroyed'); }}}],
    [2, {view: {webContents: sender}, contentVisible: true}]
  ]);
  const handlers = new Map();
  const register = (name, handler) => handlers.set(name, handler);
  const preferences = {ytContentEnabled: true, ytContentAI: 'mark', sponsorBlock: true};
  const segments = [{start: 1, end: 10}];
  const sponsorBlock = {
    skipped: 0,
    segments: async url => {
      assert.equal(url, youtubeURL);
      return segments;
    }
  };
  setupContentFilters({
    ipcMain: {handle: register, on: register},
    session,
    tabs,
    adBlock: {enabled: url => url === youtubeURL, cosmetics: () => '.ad{display:none}'},
    sponsorBlock,
    getPreferences: () => preferences
  });
  return {invoke: (name, ...args) => handlers.get(name)(...args), event, sender, segments, sponsorBlock};
}

test('built-in filters answer a live tab when another view is torn down', async () => {
  const {invoke, event, segments, sponsorBlock} = setup();
  // The early request must use the source document, which can differ from getURL().
  invoke('content-filter-bootstrap', event);
  assert.deepEqual(event.returnValue, {ads: true, visible: true});
  assert.deepEqual(invoke('content-filter-config', event), event.returnValue);
  assert.deepEqual(invoke('youtube-content-config', event), {ytContentEnabled: true, ytContentAI: 'mark'});
  assert.equal(invoke('content-cosmetics', event), '.ad{display:none}');
  assert.deepEqual(await invoke('content-sponsor', event), {enabled: true, segments});
  invoke('content-sponsor-skipped', event);
  assert.equal(sponsorBlock.skipped, 1);
});

test('content filters reject detached frames and renderers from outside the browser tabs', async () => {
  const {invoke, event, sender, sponsorBlock} = setup();
  const untrustedEvents = [
    {...event, senderFrame: null},
    {...event, get senderFrame() { throw Error('Render frame was disposed'); }},
    {...event, sender: {...sender, session: {}}},
    {...event, sender: {...sender, id: 8}}
  ];
  for (const request of untrustedEvents) {
    invoke('content-filter-bootstrap', request);
    assert.deepEqual(request.returnValue, {ads: false, visible: false});
    assert.deepEqual(invoke('youtube-content-config', request), {ytContentEnabled: false});
    assert.equal(invoke('content-cosmetics', request), '');
    assert.deepEqual(await invoke('content-sponsor', request), {enabled: false, segments: []});
    invoke('content-sponsor-skipped', request);
  }
  assert.equal(sponsorBlock.skipped, 0);
});

test('YouTube content settings and SponsorBlock stay restricted to the main frame', async () => {
  const {invoke, event} = setup();
  const request = {...event, senderFrame: {url: youtubeURL}};
  assert.deepEqual(invoke('content-filter-config', request), {ads: false, visible: true});
  assert.deepEqual(invoke('youtube-content-config', request), {ytContentEnabled: false});
  assert.deepEqual(await invoke('content-sponsor', request), {enabled: false, segments: []});
});
