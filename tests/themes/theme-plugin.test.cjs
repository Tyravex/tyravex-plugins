const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { verifyThemeManifest, readTheme, createArchive, buildTheme, verifyArchive } = require('../../scripts/theme-plugin.cjs');
const source = path.resolve(__dirname, '../../themes/aurora');
const manifest = () => JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-theme-test-'));
  fs.mkdirSync(path.join(root, 'themes', 'aurora'), { recursive: true });
  for (const name of ['manifest.json', 'README.md']) fs.copyFileSync(path.join(source, name), path.join(root, 'themes', 'aurora', name));
  t.after(() => {
    assert.ok(path.basename(root).startsWith('tyravex-theme-test-') && path.dirname(root) === path.resolve(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}

test('Aurora owns EN/PL/DE metadata and a complete declarative palette', () => {
  assert.equal(verifyThemeManifest(manifest()).id, 'tyravex.theme.aurora');
});

for (const [name, mutate] of [
  ['missing German description', m => { delete m.presentation.locales.de.description; }],
  ['non-English fallback', m => { m.name = m.presentation.locales.pl.name; }],
  ['executable root field', m => { m.script = 'evil.js'; }],
  ['CSS palette field', m => { m.themes[0].stylesheet = 'theme.css'; }],
  ['unsafe token', m => { m.themes[0].tokens.primary = 'url(javascript:alert(1))'; }],
  ['incomplete palette', m => { delete m.themes[0].tokens.background; }],
  ['invalid radius', m => { m.themes[0].tokens.radius = 25; }],
  ['duplicate palette', m => { m.themes.push(structuredClone(m.themes[0])); }],
]) test(`rejects ${name}`, () => { const m = manifest(); mutate(m); assert.throws(() => verifyThemeManifest(m)); });

test('rejects source traversal and extra files before building an archive', t => {
  const root = fixture(t);
  assert.throws(() => readTheme('../aurora', root), /directory/);
  fs.writeFileSync(path.join(root, 'themes', 'aurora', 'theme.css'), 'body{}');
  assert.throws(() => buildTheme('aurora', root), /only manifest/);
  assert.equal(fs.existsSync(path.join(root, 'dist')), false);
});

test('creates reproducible UTF-8 ZIPs and refuses to overwrite a version', t => {
  const root = fixture(t), input = readTheme('aurora', root);
  const first = createArchive(input.entries), second = createArchive(readTheme('aurora', root).entries);
  assert.ok(first.equals(second));
  assert.equal(first.readUInt16LE(6), 0x0800);
  const result = buildTheme('aurora', root);
  assert.equal(verifyArchive('aurora', root).hash, result.hash);
  assert.throws(() => buildTheme('aurora', root), /already exists/);
  assert.ok(fs.readFileSync(result.archive).equals(first));
});

test('detects changed archive, checksum and source with the same version', t => {
  const root = fixture(t), result = buildTheme('aurora', root), bytes = fs.readFileSync(result.archive);
  fs.writeFileSync(result.archive, Buffer.concat([bytes, Buffer.from('tampered')]));
  assert.throws(() => verifyArchive('aurora', root), /differs/);
  fs.writeFileSync(result.archive, bytes);
  fs.writeFileSync(result.archive + '.sha256', '0'.repeat(64));
  assert.throws(() => verifyArchive('aurora', root), /checksum/);
  fs.writeFileSync(result.archive + '.sha256', result.hash + '\n');
  fs.appendFileSync(path.join(root, 'themes', 'aurora', 'README.md'), '\nChanged source.\n');
  assert.throws(() => verifyArchive('aurora', root), /differs/);
});
