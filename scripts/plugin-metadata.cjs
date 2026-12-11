const assert = require('node:assert/strict');
const fs = require('node:fs');

const placeholders = value => (value.match(/{{[^}]+}}/g) || []).sort();
function verifyPluginMetadata(manifest) {
  assert.ok(manifest && typeof manifest === 'object', 'Plugin manifest is required');
  const presentation = manifest.presentation;
  assert.ok(presentation && typeof presentation === 'object', 'Plugin-owned presentation is required');
  assert.equal(presentation.defaultLanguage, 'en', 'English is the manifest fallback language');
  assert.ok(presentation.locales && typeof presentation.locales === 'object', 'Presentation locales are required');
  assert.deepEqual(Object.keys(presentation.locales).sort(), ['de', 'en', 'pl'], 'Presentation must include EN/PL/DE');
  for (const [language, text] of Object.entries(presentation.locales)) {
    assert.ok(text && typeof text === 'object', `Invalid presentation: ${language}`);
    assert.deepEqual(Object.keys(text).sort(), ['description', 'name'], `Presentation keys differ: ${language}`);
    for (const [field, limit] of [['name', 120], ['description', 1000]]) {
      assert.ok(typeof text[field] === 'string' && text[field].trim() === text[field] && text[field].length > 0 && text[field].length <= limit, `Invalid presentation ${field}: ${language}`);
      assert.ok(!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffd]/u.test(text[field]), `Unsafe presentation ${field}: ${language}`);
      assert.deepEqual(placeholders(text[field]), placeholders(presentation.locales.en[field]), `Presentation placeholders differ: ${language}/${field}`);
    }
  }
  assert.equal(manifest.name, presentation.locales.en.name, 'Manifest name must use its English fallback');
  assert.equal(manifest.description, presentation.locales.en.description, 'Manifest description must use its English fallback');
  return manifest;
}
if (require.main === module) {
  try {
    if (process.argv.length < 3) throw new Error('Provide at least one local manifest path');
    for (const file of process.argv.slice(2)) {
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      verifyPluginMetadata(manifest);
      console.log(`PASS: ${manifest.id} ${manifest.version}, plugin-owned English fallback and EN/PL/DE metadata`);
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { verifyPluginMetadata };
