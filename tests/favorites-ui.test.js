const {readFileSync} = require('node:fs');
const path = require('node:path');
const {createContext, runInContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

test('the bookmark button updates the star and the open favorites panel', () => {
  const source = readFileSync(path.join(__dirname, '../src/renderer/renderer.js'), 'utf8');
  const render = source.slice(source.indexOf('function render(s)'), source.indexOf('api?.onState(render)'));
  const bookmark = source.slice(source.indexOf("$('bookmark').onclick"), source.indexOf('function renderFavorites'));
  const elements = new Map();
  const $ = id => {
    if (!elements.has(id)) elements.set(id, {dataset: {}, classList: {toggle() {}}, hidden: false});
    return elements.get(id);
  };
  const url = 'https://example.com/';
  const saved = [];
  const lists = [];
  const context = createContext({
    $,
    state: {active: 1, tabs: [{id: 1, title: 'Example', url, loading: false}]},
    document: {activeElement: null, body: {classList: {toggle() {}}}},
    saved,
    renderFavorites: () => lists.push(saved.map(bookmark => bookmark.url)),
    localStorage: {setItem() {}},
    setButtonIcon() {},
    updateReloadAnimation() {},
    toast() {}
  });
  runInContext(render + bookmark, context);

  $('bookmark').onclick();
  assert.equal($('bookmark').dataset.icon, 'star-filled');
  assert.deepEqual(lists, [[url]]);
  $('bookmark').onclick();
  assert.equal($('bookmark').dataset.icon, 'star');
  assert.deepEqual(lists, [[url], []]);

  $('favorites').hidden = true;
  $('bookmark').onclick();
  assert.equal($('bookmark').dataset.icon, 'star-filled');
  assert.equal(lists.length, 2);
});
