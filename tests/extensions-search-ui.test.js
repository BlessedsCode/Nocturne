const {readFileSync} = require('node:fs');
const path = require('node:path');
const {createContext, runInContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

test('extension catalog applies only the latest search, including when it is cleared', async () => {
  const source = readFileSync(path.join(__dirname, '../src/renderer/settings.js'), 'utf8');
  const catalogState = source.slice(source.indexOf('let installedExtensions'), source.indexOf('function renderExtensionsUI'));
  const searchInput = source.slice(source.indexOf("if ($('extensions-search-input'))"), source.indexOf('function renderDiscardExceptions'));
  const input = {value: ''};
  const title = {};
  const requests = [];
  let timer;
  let rendered;
  const context = createContext({
    $: id => id === 'extensions-search-input' ? input : title,
    clearTimeout: () => { timer = undefined; },
    setTimeout: callback => { timer = callback; },
    action: (name, value) => new Promise(resolve => requests.push({name, value, resolve})),
    render: (catalog, installed) => { rendered = {catalog, installed}; }
  });
  runInContext(`${catalogState}
    const renderExtensionsUI = () => render(catalogExtensions, installedExtensions);
    ${searchInput}`, context);

  const initialLoad = runInContext('loadExtensionsSection()', context);
  input.value = 'ads';
  input.oninput();
  const oldSearch = timer();
  input.value = 'dark mode';
  input.oninput();
  const latestSearch = timer();
  assert.equal(requests[2].value, 'dark mode');
  requests[2].resolve([{id: 'dark-mode'}]);
  await latestSearch;

  requests[1].resolve([{id: 'ad-blocker'}]);
  await oldSearch;
  requests[0].resolve({installed: [{id: 'installed'}], catalog: [{id: 'default'}]});
  await initialLoad;
  assert.equal(rendered.catalog[0].id, 'dark-mode');
  assert.equal(rendered.installed[0].id, 'installed');
  assert.equal(title.textContent, 'Результаты поиска:');

  input.value = 'another query';
  input.oninput();
  const pendingSearch = timer();
  input.value = '';
  input.oninput();
  const clearSearch = timer();
  assert.equal(requests[4].name, 'extensions-list');
  requests[4].resolve({catalog: [{id: 'default'}]});
  await clearSearch;
  requests[3].resolve([{id: 'another-result'}]);
  await pendingSearch;
  assert.equal(rendered.catalog[0].id, 'default');
  assert.equal(title.textContent, 'Каталог расширений');
});
