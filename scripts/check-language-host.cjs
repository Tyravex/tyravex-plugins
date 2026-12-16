const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const Module = require('node:module');

/** Verify the exact archive against the trusted host implementation, without installing it. */
async function main(args) {
  const options = {};
  for (let i=0;i<args.length;i+=2) {
    if (!['--panel-root','--package'].includes(args[i]) || !args[i+1] || options[args[i]]) throw Error('Expected --panel-root PATH --package ZIP');
    options[args[i]]=args[i+1];
  }
  if (!options['--panel-root'] || !options['--package']) throw Error('Panel root and package are required');
  const panel = path.resolve(options['--panel-root']);
  const backend = path.join(panel,'apps/backend');
  const frontend = path.join(panel,'apps/frontend');
  const backendRequire = Module.createRequire(path.join(backend,'package.json'));
  const frontendRequire = Module.createRequire(path.join(frontend,'package.json'));
  const { inspectPluginZip } = require(path.join(backend,'dist/src/modules/plugins/package/plugin-zip-reader.js'));
  const { mergeLanguageTranslationFiles } = require(path.join(backend,'dist/src/modules/plugins/languages/language-plugin-translation-merge.js'));
  const buffer = fs.readFileSync(path.resolve(options['--package']));
  const inspected = await inspectPluginZip(buffer);
  assert.equal(inspected.manifest.type,'language');
  const JSZip = backendRequire('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const manifest = JSON.parse(await zip.file('manifest.json').async('string'));
  const resources = await Promise.all(manifest.translations.files.map(async file => JSON.parse(await zip.file(file.replace(/^\.\//,'')).async('string'))));
  const merged = mergeLanguageTranslationFiles(resources);
  const instance = frontendRequire('i18next').createInstance();
  await instance.init({lng:'en',fallbackLng:'en',resources:{en:{translation:{}}}});
  // Only the trusted host module is compiled; no executable code is loaded from the ZIP.
  const typescript = frontendRequire('typescript');
  const source = path.join(frontend,'src/shared/i18n/plugins/pluginTranslations.ts');
  const code = typescript.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:typescript.ModuleKind.CommonJS,target:typescript.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const host = new Module(source,module);
  host.filename=source;
  host.paths=Module._nodeModulePaths(path.dirname(source));
  const originalRequire=host.require.bind(host);
  host.require=id=>id==='@/shared/i18n'?{__esModule:true,default:instance}:originalRequire(id);
  host._compile(code,source);
  host.exports.validatePluginTranslations(merged);
  host.exports.registerPluginTranslations(manifest.language.code,merged);
  assert.equal(instance.t('setup.steps.0',{lng:manifest.language.code}),merged.setup.steps['0']);
  assert.equal(instance.t('setup.steps.4',{lng:manifest.language.code}),merged.setup.steps['4']);
  const invalid = {...merged, setup:{...merged.setup, steps:['Array values must be refused']}};
  assert.throws(()=>mergeLanguageTranslationFiles([invalid]));
  assert.throws(()=>host.exports.validatePluginTranslations(invalid));
  console.log(`PASS: ${manifest.id} ${manifest.version} exact ZIP inspected by backend, registered by frontend, setup labels resolved; invalid arrays rejected by both hosts.`);
}
if(require.main===module) main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});
module.exports={main};
