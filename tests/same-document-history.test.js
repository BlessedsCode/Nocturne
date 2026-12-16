const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {runInNewContext} = require('node:vm');

const main = readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
const start = 'https://example.com/start';
const video = 'https://example.com/watch?id=123';

function registerNavigationHandlers({loading = false} = {}) {
  const handlers = new Map();
  const visits = [];
  const messages = [];
  const tab = {url: start, title: 'Video demo', loading};
  const context = {
    onContents: (event, handler) => handlers.set(event, handler),
    profile: {visit: (...args) => visits.push(args)},
    state() {},
    t: tab,
    wc: {send: message => messages.push(message)}
  };
  for (const name of ['did-stop-loading', 'did-navigate-in-page']) {
    const pattern = new RegExp(`  onContents\\('${name}', [\\s\\S]*?\\n  \\}\\);`);
    const match = main.match(pattern);
    assert.ok(match, `Missing navigation handler: ${name}`);
    runInNewContext(match[0], context);
  }
  return {
    tab, visits, messages,
    navigateInPage: (url, isMainFrame = true) => handlers.get('did-navigate-in-page')({}, url, isMainFrame),
    stopLoading: () => handlers.get('did-stop-loading')()
  };
}

test('same-document routes are recorded for the main frame only', () => {
  const {tab, visits, messages, navigateInPage} = registerNavigationHandlers();
  navigateInPage(video, false);
  assert.equal(tab.url, start);
  assert.deepEqual(visits, []);
  assert.deepEqual(messages, []);

  navigateInPage(video);
  assert.equal(tab.url, video);
  assert.deepEqual(visits, [[video, tab.title]]);
  assert.deepEqual(messages, ['content-page-url']);
});

test('a same-document navigation during full loading is recorded once when loading stops', () => {
  const {tab, visits, navigateInPage, stopLoading} = registerNavigationHandlers({loading: true});
  navigateInPage(video);
  assert.deepEqual(visits, []);
  stopLoading();
  assert.equal(tab.loading, false);
  assert.deepEqual(visits, [[video, tab.title]]);
});

test('anchor-only changes update the tab and filters without creating visits', () => {
  const {tab, visits, messages, navigateInPage} = registerNavigationHandlers();
  navigateInPage(start + '#first');
  navigateInPage(start + '#second');
  assert.equal(tab.url, start + '#second');
  assert.deepEqual(messages, ['content-page-url', 'content-page-url']);
  assert.deepEqual(visits, []);
});
