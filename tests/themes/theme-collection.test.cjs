const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readTheme, createArchive } = require('../../scripts/theme-plugin.cjs');
const root = path.resolve(__dirname, '../..');
const names = fs.readdirSync(path.join(root, 'themes')).filter(name => fs.statSync(path.join(root, 'themes', name)).isDirectory());
const luminance = hex => {
  const linear = hex.match(/[a-f0-9]{2}/gi).map(value => parseInt(value,16)/255).map(value => value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4);
  return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
};
const contrast = (first,second) => {const a=luminance(first),b=luminance(second); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
test('all theme directories have unique plugin IDs and palette identities', () => {
  const manifests=names.map(name=>readTheme(name).manifest);
  assert.equal(new Set(manifests.map(manifest=>manifest.id)).size, names.length);
  const palettes=manifests.flatMap(manifest=>manifest.themes.map(theme=>manifest.id+':'+theme.key));
  assert.equal(new Set(palettes).size,palettes.length);
});
for (const name of names) test(name+' metadata and ZIP remain self-contained and reproducible', () => {
  const source = readTheme(name);
  assert.equal(source.manifest.id, 'tyravex.theme.'+name);
  assert.ok(createArchive(source.entries).equals(createArchive(readTheme(name).entries)));
  for (const language of ['en','pl','de']) assert.ok(source.manifest.presentation.locales[language].description);
});
// Text must remain readable on both ordinary and elevated cards. Button labels use white in the current panel.
for (const name of ['obsidian','emerald','ocean']) test(name+' maintains readable foregrounds and white primary-button labels', () => {
  const {tokens} = readTheme(name).manifest.themes[0];
  for (const surface of ['background','surface','surfaceElevated']) {
    assert.ok(contrast(tokens.textPrimary,tokens[surface])>=4.5, 'Primary text contrast: '+surface);
    assert.ok(contrast(tokens.textSecondary,tokens[surface])>=4.5, 'Secondary text contrast: '+surface);
    assert.ok(contrast(tokens.accent,tokens[surface])>=4.5, 'Accent text contrast: '+surface);
  }
  assert.ok(contrast('#ffffff',tokens.primary)>=4.5,'White button text contrast');
});
