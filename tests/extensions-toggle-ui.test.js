const {readFileSync} = require('node:fs');
const path = require('node:path');
const {createContext, runInContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

test('extension controls preserve confirmed state across rerenders and restore it on error', async () => {
  const source = readFileSync(path.join(__dirname, '../src/renderer/settings.js'), 'utf8');
  const factory = source.slice(source.indexOf('function createExtensionCard'), source.indexOf("if ($('ext-filter-all'))"));
  const createElement = tag => ({tag, dataset: {}, children: [], append(...nodes) { this.children.push(...nodes); }});
  const findCheckbox = node => node.tag === 'input' ? node : node.children?.map(findCheckbox).find(Boolean);
  const findStatus = node => ['Включено', 'Отключено', 'Не загрузилось'].includes(node.textContent?.trim())
    ? node : node.children?.map(findStatus).find(Boolean);
  const original = {id: 'extension', name: 'Example', enabled: true};
  const installedExtensions = [original];
  const requests = [];
  let rerendered = 0;
  const context = createContext({
    installedExtensions,
    document: {createElement, createTextNode: textContent => ({textContent})},
    action: (name, value) => new Promise(resolve => requests.push({name, value, resolve})),
    toast() {},
    renderExtensionsUI() { rerendered++; }
  });
  runInContext(factory, context);
  const card = () => runInContext('createExtensionCard(installedExtensions[0], true)', context);
  const checkbox = () => findCheckbox(card());

  const before = checkbox();
  before.checked = false;
  const disable = before.onchange();
  assert.equal(requests[0].name, 'extensions-toggle');
  assert.equal(requests[0].value.enabled, false);
  installedExtensions[0] = {...original};
  requests[0].resolve([{...original, enabled: false}]);
  await disable;
  assert.equal(before.checked, false);
  assert.equal(before.disabled, false);
  assert.equal(rerendered, 1);
  const after = checkbox();
  assert.equal(after.checked, false);

  after.checked = true;
  const enable = after.onchange();
  requests[1].resolve({error: 'Could not load extension'});
  await enable;
  assert.equal(after.checked, false);
  assert.equal(after.disabled, false);
  assert.equal(checkbox().checked, false);

  installedExtensions[0] = {...original, enabled: false, loadFailed: true};
  const failedCard = card();
  assert.equal(findStatus(failedCard).textContent.trim(), 'Не загрузилось');
  const retryCheckbox = findCheckbox(failedCard);
  retryCheckbox.checked = true;
  const retry = retryCheckbox.onchange();
  installedExtensions[0] = {...installedExtensions[0]};
  requests[2].resolve([{...original, enabled: true, loadFailed: false}]);
  await retry;
  assert.equal(retryCheckbox.checked, true);
  assert.equal(findStatus(failedCard).textContent.trim(), 'Включено');
  assert.equal(findStatus(card()).textContent.trim(), 'Включено');
});
