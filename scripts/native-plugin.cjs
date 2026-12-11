const fs = require('node:fs');
const path = require('node:path');
const { verify } = require('./native-plugin/verify.cjs');
const { definitions, definition } = require('./native-plugin/registry.cjs');
const { plan, apply } = require('./native-plugin/sync.cjs');
const repository = path.resolve(__dirname, '..');
function main(args) {
  const [command = 'verify', ...flags] = args;
  if (!['verify', 'compare', 'sync'].includes(command)) throw new Error('Expected verify, compare or sync');
  const options = {};
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (!['--panel', '--plugin', '--apply'].includes(flag) || flag in options) throw new Error(`Unknown or duplicate option: ${flag}`);
    if (flag === '--apply') options[flag] = true;
    else {
      if (!flags[i + 1] || flags[i + 1].startsWith('--')) throw new Error(`Missing value: ${flag}`);
      options[flag] = flags[++i];
    }
  }
  if (options['--apply'] && command !== 'sync') throw new Error('--apply is only valid for sync');
  const selection = options['--plugin'] || (command === 'verify' ? 'all' : 'support-center');
  if (selection === 'all' && command !== 'verify') throw new Error('Select one vetted plugin for compare or sync');
  const chosen = selection === 'all' ? Object.keys(definitions) : [definition(selection).key];
  const plugins = chosen.map(key => {
    const vetted = definition(key);
    const plugin = verify(path.join(repository, vetted.path));
    if (plugin.manifest.id !== vetted.id) throw new Error('Plugin directory and manifest identity differ');
    return plugin;
  });
  const catalog = JSON.parse(fs.readFileSync(path.join(repository, 'native-plugins.json'), 'utf8'));
  if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.plugins) || catalog.plugins.length !== Object.keys(definitions).length)
    throw new Error('Native catalog does not match the vetted registry');
  const ids = new Set();
  for (const entry of catalog.plugins) {
    const vetted = definition(entry.id);
    if (ids.has(entry.id) || entry.path !== vetted.path || entry.distribution !== 'source' || entry.runtime !== 'native' || entry.type !== 'integration' || entry.requiresHostIntegration !== true || entry.repositoryUrl !== 'https://github.com/Tyravex/tyravex-plugins')
      throw new Error('Invalid native catalog entry');
    ids.add(entry.id);
  }
  for (const plugin of plugins) {
    const entry = catalog.plugins.find(value => value.id === plugin.manifest.id);
    if (!entry || entry.version !== plugin.manifest.version || entry.name !== plugin.manifest.name || entry.description !== plugin.manifest.description || JSON.stringify(entry.presentation) !== JSON.stringify(plugin.manifest.presentation)) throw new Error('Native catalog does not match the plugin-owned metadata');
    console.log(`PASS: ${plugin.manifest.id} ${plugin.manifest.version}, ${plugin.lock.files.length} source files, PL/EN/DE, migration inventory, integrity`);
  }
  if (command === 'verify') return;
  if (!options['--panel']) throw new Error('--panel PATH is required');
  const plugin = plugins[0];
  const proposal = plan(plugin, options['--panel']);
  const changed = proposal.changes.filter(change => change.state !== 'UNCHANGED');
  for (const change of changed) console.log(`${change.state}: ${change.path}`);
  console.log(`Source plan: ${proposal.changes.length - changed.length} unchanged, ${changed.length} differences`);
  if (command === 'compare' && changed.length) throw new Error('Panel source differs from this plugin snapshot');
  if (command === 'sync' && options['--apply']) {
    apply(plugin, proposal);
    console.log('PASS: Source synchronized; no database operations or application processes were started.');
  } else if (command === 'sync') console.log('Read-only plan. Use --apply only after reviewing differences.');
}
try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
