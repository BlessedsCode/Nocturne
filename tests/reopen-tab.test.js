const {readFileSync} = require('node:fs');
const path = require('node:path');
const {runInNewContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

test('reopening a closed tab explicitly activates it and keeps the tab limit', async () => {
  const source = readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
  const start = source.indexOf('async function runBrowserAction(');
  const end = source.indexOf('function attachBrowserControls(', start);
  const closedTabs = ['https://example.org/', 'https://example.com/'];
  const opened = [];
  const tabs = {size: 40};
  const runBrowserAction = runInNewContext(source.slice(start, end) + '\nrunBrowserAction', {
    tabs, closedTabs, overlay: true, pageContents() {}, tell() {},
    newTab: (url, options) => opened.push([url, options?.background])
  });

  await runBrowserAction('reopen-tab');
  assert.equal(closedTabs.length, 2);
  assert.deepEqual(opened, []);

  tabs.size--;
  await runBrowserAction('reopen-tab');
  assert.deepEqual(opened, [['https://example.com/', false]]);
  assert.deepEqual(closedTabs, ['https://example.org/']);
});
