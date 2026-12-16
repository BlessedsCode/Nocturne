const {readFileSync} = require('node:fs');
const path = require('node:path');
const {runInNewContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

test('searching for a settings section title reveals all cards in the matching section', () => {
  const source = readFileSync(path.join(__dirname, '../src/renderer/settings.js'), 'utf8');
  const start = source.indexOf("$('settings-search').oninput");
  const handler = source.slice(start, source.indexOf('loadBrowserSettings();', start));
  const input = {value: ''};
  const emptyMessage = {};
  const memory = {textContent: 'Экономия памяти'};
  const links = {textContent: 'Открытие ссылок'};
  const theme = {textContent: 'Цвет интерфейса'};
  const section = (title, cards) => ({
    textContent: [title, ...cards.map(card => card.textContent)].join(' '),
    querySelector: selector => selector === ':scope > h2' ? {textContent: title} : null,
    querySelectorAll: selector => selector === '.setting-card' ? cards : []
  });
  const tabs = section('Управление вкладками', [memory, links]);
  const appearance = section('Внешний вид', [theme]);
  const active = {dataset: {section: 'tabs'}};
  let selected;
  runInNewContext(handler, {
    $: id => id === 'settings-search' ? input : emptyMessage,
    document: {querySelectorAll: () => [tabs, appearance], querySelector: () => active},
    selectSettingsSection: value => { selected = value; }
  });
  const search = value => { input.value = value; input.oninput(); };

  search('экономия памяти');
  assert.equal(tabs.hidden, false);
  assert.equal(memory.hidden, false);
  assert.equal(links.hidden, true);

  search('  Управление вкладками  ');
  assert.equal(tabs.hidden, false);
  assert.equal(memory.hidden, false);
  assert.equal(links.hidden, false);
  assert.equal(appearance.hidden, true);
  assert.equal(emptyMessage.hidden, true);

  search('несуществующий раздел');
  assert.equal(tabs.hidden, true);
  assert.equal(appearance.hidden, true);
  assert.equal(emptyMessage.hidden, false);
  search('');
  assert.equal(selected, 'tabs');
});
