const {readFileSync} = require('node:fs');
const path = require('node:path');
const {createContext, runInContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

test('editing a quick link opens its panel or leaves it open', async () => {
  const source = readFileSync(path.join(__dirname, '../src/renderer/renderer.js'), 'utf8');
  const panels = source.slice(source.indexOf('const dockedPanels'), source.indexOf('let draggedTabId'));
  const edit = source.slice(source.indexOf('function editLink'), source.indexOf('function renderQuickLinks'));
  const panel = {id: 'links-panel', hidden: false};
  const link = {id: 'test', name: 'Example', url: 'https://example.com/', home: true, sidebar: false};
  const controls = new Map([[panel.id, panel]]);
  const commands = [];
  const $ = id => {
    if (!controls.has(id)) controls.set(id, {classList: {toggle() {}, remove() {}}, focus() {}});
    return controls.get(id);
  };
  let onLinkAction;
  const context = createContext({
    $,
    panelIds: [panel.id],
    preferences: {animations: false},
    document: {dispatchEvent() {}},
    Event,
    command: (name, value) => commands.push([name, value]),
    renderLinksManager() {},
    links: [link],
    api: {onLinkAction: callback => { onLinkAction = callback; }}
  });
  runInContext(panels + edit, context);

  await onLinkAction({id: link.id, kind: 'edit'});
  assert.equal(panel.hidden, false);
  assert.equal($('link-name').value, link.name);
  assert.deepEqual(commands, []);

  panel.hidden = true;
  $('link-id').value = '';
  await onLinkAction({id: link.id, kind: 'edit'});
  assert.equal(panel.hidden, false);
  assert.equal($('link-id').value, link.id);
  assert.deepEqual(commands, [['overlay', true]]);
});
