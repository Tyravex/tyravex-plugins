const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { verifyPluginMetadata } = require('../../scripts/plugin-metadata.cjs');
const root = path.resolve(__dirname, '../..');
const files = ['languages/german/manifest.json', 'integrations/support-center/manifest.json', 'integrations/user-last-seen/manifest.json'];
for (const file of files) {
  const source = () => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  test(`${file}: owns English fallback and complete localized names/descriptions`, () => {
    verifyPluginMetadata(source());
  });
  test(`${file}: refuses missing locale, missing field and non-English default fallback`, () => {
    let m = source(); delete m.presentation.locales.de;
    assert.throws(() => verifyPluginMetadata(m), /EN\/PL\/DE/);
    m = source(); delete m.presentation.locales.pl.description;
    assert.throws(() => verifyPluginMetadata(m), /keys differ/);
    m = source(); m.name = m.presentation.locales.pl.name;
    assert.throws(() => verifyPluginMetadata(m), /English fallback/);
    m = source(); m.presentation.defaultLanguage = 'de';
    assert.throws(() => verifyPluginMetadata(m), /fallback language/);
  });
  test(`${file}: preserves interpolation multiplicity and rejects unsafe text`, () => {
    let m = source();
    m.presentation.locales.de.description += ' {{private}}';
    assert.throws(() => verifyPluginMetadata(m), /placeholders differ/);
    m = source(); m.presentation.locales.pl.name += '\u202e';
    assert.throws(() => verifyPluginMetadata(m), /Unsafe/);
    m = source(); m.presentation.locales.en.description = 'Shows {{count}} of {{count}}.';
    m.description = m.presentation.locales.en.description;
    m.presentation.locales.pl.description = 'Pokazuje {{count}} z {{count}}.';
    m.presentation.locales.de.description = 'Zeigt {{count}} von {{count}}.';
    verifyPluginMetadata(m);
    m.presentation.locales.de.description = 'Zeigt {{count}}.';
    assert.throws(() => verifyPluginMetadata(m), /placeholders differ/);
  });
}
