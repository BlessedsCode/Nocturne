const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {setupDownloads} = require('../src/main/downloads');

test('an unavailable automatic download directory falls back to Save As and allows cancellation', async t => {
  const artifacts = path.resolve('artifacts');
  fs.mkdirSync(artifacts, {recursive: true});
  const directory = fs.mkdtempSync(path.join(artifacts, 'invalid-download-directory-'));
  t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  const downloadDirectory = path.join(directory, 'old-location');
  fs.writeFileSync(downloadDirectory, 'This path is no longer a directory.');
  const session = new EventEmitter();
  const app = Object.assign(new EventEmitter(), {getPath: () => directory});
  const download = setupDownloads({
    session, app, shell: {}, notify: () => {},
    getPreferences: () => ({askDownload: false, downloadDirectory}),
    scanner: {status: () => ({})}
  });
  let savePathWasSet = false;
  const item = Object.assign(new EventEmitter(), {
    getURL: () => 'https://example.com/document.txt',
    getFilename: () => 'document.txt',
    getTotalBytes: () => 10,
    getReceivedBytes: () => 0,
    getSavePath: () => '',
    setSavePath: () => { savePathWasSet = true; }
  });

  assert.doesNotThrow(() => session.emit('will-download', {}, item));
  assert.equal(savePathWasSet, false, 'The Save As fallback must leave the path unset');
  const [pending] = download.snapshot();
  assert.equal(pending.active, true);
  assert.equal(pending.path, '');
  item.emit('done', {}, 'cancelled');

  const [cancelled] = download.snapshot();
  assert.equal(cancelled.active, false);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.path, '');
  assert.equal(cancelled.scan.state, 'unchecked');
  assert.equal(JSON.parse(fs.readFileSync(path.join(directory, 'downloads.json'), 'utf8'))[0].status, 'cancelled');
  await download.command('remove', cancelled.id);
  assert.deepEqual(download.snapshot(), []);
});
