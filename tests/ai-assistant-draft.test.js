const {readFileSync} = require('node:fs');
const path = require('node:path');
const {createContext, runInContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

test('reopening the AI assistant preserves a draft and prefills an empty prompt', async () => {
  const source = readFileSync(path.join(__dirname, '../src/renderer/ai-assistant-ui.js'), 'utf8');
  const open = source.slice(source.indexOf(' async function open()'), source.indexOf(' let savingKey'));
  const input = {value: '', focus() {}};
  const address = {value: ''};
  const search = {value: 'Previous home search'};
  const tab = {id: 1, url: ''};
  const context = createContext({
    input,
    surface: {hidden: true, id: 'ai-assistant'},
    configured: false,
    setup: {},
    connection: {},
    panel() {},
    action: async () => ({configured: true}),
    state: {tabs: [tab], active: tab.id},
    $: id => id === 'address' ? address : search
  });
  runInContext(open, context);

  await runInContext('open()', context);
  assert.equal(input.value, search.value);
  input.value = 'Unsent question';
  await runInContext('open()', context);
  assert.equal(input.value, 'Unsent question');

  tab.url = 'https://example.com/';
  address.value = 'Search from the address bar';
  await runInContext('open()', context);
  assert.equal(input.value, 'Unsent question');
  input.value = '';
  await runInContext('open()', context);
  assert.equal(input.value, address.value);
});

test('a failed AI reply preserves a new draft and restores the question when the prompt is empty', async () => {
  const source = readFileSync(path.join(__dirname, '../src/renderer/ai-assistant-ui.js'), 'utf8');
  const submit = source.slice(source.indexOf(' form.onsubmit=async'), source.indexOf(' input.onkeydown='));
  const question = 'Submitted question';
  const response = {error: 'Offline'};
  const input = {value: question};
  const status = {};
  let reply;
  const context = createContext({
    form: {}, input, status, busy: false, configured: true, serial: 0,
    ideas: {}, messages: [], pending() {}, bubble() {},
    event: {preventDefault() {}},
    action: () => new Promise(resolve => { reply = resolve; })
  });
  runInContext(submit, context);

  for (const draft of ['New draft while waiting', '']) {
    input.value = question;
    const sent = runInContext('form.onsubmit(event)', context);
    assert.equal(input.value, '');
    input.value = draft;
    reply(response);
    await sent;
    assert.equal(input.value, draft || question);
    assert.equal(status.textContent, response.error);
  }
});
