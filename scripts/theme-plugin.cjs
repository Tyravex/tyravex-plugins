const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { verifyPluginMetadata } = require('./plugin-metadata.cjs');

const repositoryRoot = path.resolve(__dirname, '..');
const colorKeys = ['background', 'surface', 'surfaceElevated', 'border', 'primary', 'accent', 'textPrimary', 'textSecondary', 'success', 'warning', 'danger'];
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffd]/u.test(value);
const keys = (value, allowed) => assert.ok(plainObject(value) && Object.keys(value).every(key => allowed.includes(key)), 'Unsupported manifest or palette fields');

function verifyThemeManifest(manifest) {
  keys(manifest, ['schemaVersion', 'id', 'type', 'version', 'compatibility', 'name', 'description', 'presentation', 'themes']);
  assert.equal(manifest.schemaVersion, 1, 'Expected schemaVersion 1');
  assert.equal(manifest.type, 'theme', 'Expected a declarative theme plugin');
  assert.ok(typeof manifest.id === 'string' && manifest.id.length <= 80 && /^tyravex\.theme\.[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(manifest.id), 'Invalid theme plugin ID');
  assert.ok(typeof manifest.version === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version), 'Invalid plugin version');
  verifyPluginMetadata(manifest);
  if (manifest.compatibility !== undefined) {
    keys(manifest.compatibility, ['pluginApiVersion', 'minimumPanelVersion']);
    assert.equal(manifest.compatibility.pluginApiVersion, 1, 'Expected plugin API version 1');
    assert.ok(typeof manifest.compatibility.minimumPanelVersion === 'string' && /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.test(manifest.compatibility.minimumPanelVersion), 'Invalid minimum panel version');
  }
  assert.ok(Array.isArray(manifest.themes) && manifest.themes.length >= 1 && manifest.themes.length <= 12, 'Expected 1-12 palettes');
  const seen = new Set();
  for (const theme of manifest.themes) {
    keys(theme, ['key', 'name', 'description', 'tokens']);
    assert.ok(typeof theme.key === 'string' && theme.key.length <= 60 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(theme.key) && !seen.has(theme.key), 'Invalid or duplicate palette key');
    seen.add(theme.key);
    assert.ok(text(theme.name, 100), 'Invalid palette name');
    assert.ok(theme.description === undefined || text(theme.description, 500), 'Invalid palette description');
    keys(theme.tokens, [...colorKeys, 'radius']);
    assert.equal(Object.keys(theme.tokens).length, colorKeys.length + 1, 'Expected complete palette tokens');
    for (const key of colorKeys) assert.ok(typeof theme.tokens[key] === 'string' && /^#[a-f0-9]{6}$/i.test(theme.tokens[key]), `Invalid color: ${key}`);
    assert.ok(Number.isInteger(theme.tokens.radius) && theme.tokens.radius >= 0 && theme.tokens.radius <= 24, 'Invalid corner radius');
  }
  return manifest;
}

function readTheme(theme, root = repositoryRoot) {
  assert.ok(typeof theme === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(theme), 'Invalid theme directory');
  const source = path.join(root, 'themes', theme);
  assert.ok(fs.lstatSync(source).isDirectory() && !fs.lstatSync(source).isSymbolicLink(), 'Theme source must be a regular directory');
  const names = fs.readdirSync(source).sort();
  assert.deepEqual(names, ['README.md', 'manifest.json'], 'Theme ZIP source may contain only manifest.json and README.md');
  const entries = names.map(name => {
    const file = path.join(source, name), stat = fs.lstatSync(file);
    assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 1024 * 1024, 'Invalid theme source file');
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file));
    return { name, bytes: Buffer.from(decoded.replace(/\r\n/g, '\n'), 'utf8') };
  });
  const manifest = verifyThemeManifest(JSON.parse(entries.find(entry => entry.name === 'manifest.json').bytes.toString('utf8')));
  return { manifest, entries };
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Small reproducible ZIP: stored files, UTF-8 names, fixed timestamp, no extra attributes. */
function createArchive(entries) {
  const local = [], central = [];
  let offset = 0;
  for (const { name, bytes } of entries) {
    const filename = Buffer.from(name, 'utf8'), crc = crc32(bytes);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(0x21, 12); header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(bytes.length, 18); header.writeUInt32LE(bytes.length, 22); header.writeUInt16LE(filename.length, 26);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8); directory.writeUInt16LE(0x21, 14); directory.writeUInt32LE(crc, 16);
    directory.writeUInt32LE(bytes.length, 20); directory.writeUInt32LE(bytes.length, 24);
    directory.writeUInt16LE(filename.length, 28); directory.writeUInt32LE(offset, 42);
    local.push(header, filename, bytes); central.push(directory, filename);
    offset += header.length + filename.length + bytes.length;
  }
  const centralBytes = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBytes, end]);
}

function artifactPath(manifest, root) {
  const dist = path.join(root, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  assert.ok(fs.lstatSync(dist).isDirectory() && !fs.lstatSync(dist).isSymbolicLink(), 'Artifact directory must not be a symlink');
  return path.join(dist, `${manifest.id}-${manifest.version}.zip`);
}

function buildTheme(theme, root = repositoryRoot) {
  const { manifest, entries } = readTheme(theme, root);
  const archive = artifactPath(manifest, root), checksum = archive + '.sha256';
  assert.ok(!fs.existsSync(archive) && !fs.existsSync(checksum), 'Artifact already exists; use verify-archive or increase the plugin version');
  const bytes = createArchive(entries), hash = sha256(bytes);
  fs.writeFileSync(archive, bytes, { flag: 'wx' });
  fs.writeFileSync(checksum, hash + '\n', { flag: 'wx' });
  return verifyArchive(theme, root);
}

function verifyArchive(theme, root = repositoryRoot) {
  const { manifest, entries } = readTheme(theme, root);
  const archive = artifactPath(manifest, root);
  for (const file of [archive, archive + '.sha256']) assert.ok(fs.lstatSync(file).isFile() && !fs.lstatSync(file).isSymbolicLink(), 'Expected a regular artifact file');
  const bytes = fs.readFileSync(archive), hash = sha256(bytes);
  assert.ok(bytes.equals(createArchive(entries)), 'Archive differs from the validated source');
  assert.equal(fs.readFileSync(archive + '.sha256', 'utf8').trim(), hash, 'Archive checksum mismatch');
  return { manifest, archive, hash };
}

if (require.main === module) {
  try {
    const [command, flag, theme, ...extra] = process.argv.slice(2);
    assert.ok(['verify', 'build', 'verify-archive'].includes(command) && flag === '--theme' && theme && !extra.length, 'Usage: node scripts/theme-plugin.cjs verify|build|verify-archive --theme aurora');
    if (command === 'verify') {
      const { manifest } = readTheme(theme);
      console.log(`PASS: ${manifest.id} ${manifest.version}, declarative palette and EN/PL/DE presentation`);
    } else {
      const result = command === 'build' ? buildTheme(theme) : verifyArchive(theme);
      console.log(`PASS: ${result.archive}\nSHA-256: ${result.hash}`);
      console.log('Local installable package; registry and publication remain unchanged.');
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { verifyThemeManifest, readTheme, createArchive, buildTheme, verifyArchive };
