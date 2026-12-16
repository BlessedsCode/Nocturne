const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {ExtensionsManager, crxToZip, normalizeKey} = require('../src/main/extensions');

test('crxToZip handles raw zip and crx magic headers', () => {
  const pkZip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x01, 0x02]);
  assert.deepEqual(crxToZip(pkZip), pkZip);

  // CRX3 mock
  const headerLen = 8;
  const crx3 = Buffer.alloc(12 + headerLen + 4);
  crx3.write('Cr24', 0);
  crx3.writeUInt32LE(3, 4);
  crx3.writeUInt32LE(headerLen, 8);
  crx3.fill(0xaa, 12, 12 + headerLen);
  crx3.fill(0xbb, 12 + headerLen);
  const zipPart = crxToZip(crx3);
  assert.equal(zipPart.length, 4);
  assert.equal(zipPart[0], 0xbb);
});

test('normalizeKey cleans spaces and punctuation', () => {
  assert.equal(normalizeKey('uBlock Origin'), 'ublockorigin');
  assert.equal(normalizeKey('uBlock Origin!'), 'ublockorigin');
  assert.equal(normalizeKey('Тёмная тема (Dark Reader)'), 'тёмнаятемаdarkreader');
});

test('ExtensionsManager deduplicates catalog and handles install/toggle/remove', async () => {
  const tmpDir = path.resolve('artifacts', 'test-ext-' + Date.now());
  const fakeSession = {
    extensions: {
      loadExtension: async () => ({id: 'runtime-123'}),
      removeExtension: async () => {}
    }
  };

  const mgr = new ExtensionsManager({
    directory: tmpDir,
    session: fakeSession,
    fetch: async () => ({
      ok: true,
      json: async () => ({
        results: [
          {
            slug: 'darkreader',
            name: 'Dark Reader',
            summary: 'Dark theme',
            current_version: {file: {url: 'https://example.com/dark.xpi'}}
          }
        ]
      })
    })
  });

  await mgr.initialize();
  assert.equal(mgr.listInstalled().length, 0);

  const results = await mgr.search('dark');
  const darkReader = results.find(r => r.name === 'Dark Reader');
  assert(darkReader, 'Dark Reader must exist in search results');
  // Deduplicated sources should contain both chrome and firefox
  assert(darkReader.sources.includes('chrome'));
  assert(darkReader.sources.includes('firefox'));

  // Test toggle & remove on mock item
  mgr.installed.push({
    id: 'test-ext',
    name: 'Test Extension',
    version: '1.0',
    enabled: true,
    unpackedPath: tmpDir,
    runtimeId: 'test-runtime'
  });
  await mgr.saveConfig();
  assert.equal(mgr.listInstalled().length, 1);

  await mgr.toggle('test-ext', false);
  assert.equal(mgr.listInstalled()[0].enabled, false);

  await mgr.remove('test-ext');
  assert.equal(mgr.listInstalled().length, 0);

  await fs.rm(tmpDir, {recursive: true, force: true});
});

test('extension loading does not grant local file access',async()=>{
 let options;const mgr=new ExtensionsManager({directory:'unused',session:{extensions:{loadExtension:async(_path,value)=>{options=value;return {id:'test'};}}}});await mgr._loadIntoSession('fixture');assert.equal(options.allowFileAccess,false);
});

test('a damaged extension list preserves valid entries and does not prevent startup', async t => {
  const artifacts = path.resolve('artifacts');
  await fs.mkdir(artifacts, {recursive: true});
  const directory = await fs.mkdtemp(path.join(artifacts, 'extension-config-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const configFile = path.join(directory, 'installed.json');
  const loaded = [];
  const session = {extensions: {loadExtension: async folder => {
    loaded.push(folder);
    return {id: 'runtime-id'};
  }}};
  const valid = {id: 'working', name: 'Working extension', enabled: true, unpackedPath: directory};

  for (const [data, expected] of [
    [{extensions: [valid]}, []],
    [[null, {}, 7, {id: 'invalid', name: 42}, valid], ['working']]
  ]) {
    const original = JSON.stringify(data);
    await fs.writeFile(configFile, original, 'utf8');
    const manager = new ExtensionsManager({directory, session});
    await manager.initialize();
    assert.deepEqual(manager.listInstalled().map(record => record.id), expected);
    assert.equal(await fs.readFile(configFile, 'utf8'), original);
  }

  assert.deepEqual(loaded, [directory]);
});

test('unavailable extensions are reported until a successful retry without rewriting preferences at startup', async t => {
  const artifacts = path.resolve('artifacts');
  await fs.mkdir(artifacts, {recursive: true});
  const directory = await fs.mkdtemp(path.join(artifacts, 'extension-load-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const file = path.join(directory, 'installed.json');
  const rejected = path.join(directory, 'rejected');
  const working = path.join(directory, 'working');
  const missing = path.join(directory, 'missing');
  await Promise.all([fs.mkdir(rejected), fs.mkdir(working)]);
  const config = JSON.stringify([missing, rejected, working].map(unpackedPath => {
    const name = path.basename(unpackedPath);
    return {id: name, name, unpackedPath, enabled: true};
  }));
  await fs.writeFile(file, config, 'utf8');

  const loads = [];
  let rejectLoad = true;
  const log = t.mock.method(console, 'error', () => {});
  const manager = new ExtensionsManager({directory, session: {extensions: {
    loadExtension: async folder => {
      loads.push(folder);
      if (folder === rejected && rejectLoad) throw new Error('Runtime declined the extension');
      return {id: path.basename(folder)};
    }
  }}});
  await manager.initialize();

  const status = () => manager.listInstalled().map(({id, enabled, loadFailed}) => [id, enabled, loadFailed]);
  assert.deepEqual(status(), [['missing', false, true], ['rejected', false, true], ['working', true, false]]);
  assert.deepEqual(loads, [rejected, working]);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(await fs.readFile(file, 'utf8'), config);

  rejectLoad = false;
  await manager.toggle('rejected', true);
  assert.deepEqual(status(), [['missing', false, true], ['rejected', true, false], ['working', true, false]]);
  assert.deepEqual(loads, [rejected, working, rejected]);
  assert.equal(JSON.parse(await fs.readFile(file, 'utf8'))[0].enabled, true);
});
