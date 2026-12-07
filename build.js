// Build: node build.js  ->  public/index.html (single self-contained file) + public/data/*.json|csv
const fs = require('fs');
const path = require('path');
const root = __dirname;
const dataDir = path.join(root, 'data');
const out = path.join(root, 'public');
fs.mkdirSync(path.join(out, 'data'), {recursive: true});

const map = {sources: 'sources', talukas: 'talukas', port: 'port_milestones', stakeholders: 'stakeholders', schemes: 'schemes',
  institutions: 'institutions', establishments: 'establishments', occupations: 'occupations', risks: 'risks',
  comparators: 'comparators', assumptions: 'assumptions', changelog: 'changelog'};
const D = {};
for (const [k, f] of Object.entries(map)) D[k] = JSON.parse(fs.readFileSync(path.join(dataDir, f + '.json'), 'utf8'));

// basic integrity checks
const ids = new Set(D.sources.map(s => s.id));
const refs = [];
D.talukas.forEach(t => refs.push(...t.sources));
['port', 'stakeholders', 'schemes', 'institutions', 'establishments'].forEach(k => D[k].forEach(r => r.source && refs.push(r.source)));
D.comparators.forEach(c => refs.push(...c.sources));
const missing = refs.filter(r => !ids.has(r));
if (missing.length) { console.error('Missing source ids:', [...new Set(missing)]); process.exit(1); }
const dup = D.sources.map(s => s.id).filter((v, i, a) => a.indexOf(v) !== i);
if (dup.length) { console.error('Duplicate source ids:', dup); process.exit(1); }

let chartjs = '';
const cj = ['node_modules/chart.js/dist/chart.umd.min.js', 'vendor/chart.umd.min.js'].map(p => path.join(root, p)).find(p => fs.existsSync(p));
if (!cj) { console.error('Chart.js not found: run npm install'); process.exit(1); }
chartjs = fs.readFileSync(cj, 'utf8');
const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync(path.join(root, 'src/app.html'), 'utf8');
html = html.replace('/*__CHARTJS__*/', () => safe(chartjs))
  .replace('/*__DATA__*/', () => safe(JSON.stringify(D)))
  .replace('/*__APPJS__*/', () => safe(app));
fs.writeFileSync(path.join(out, 'index.html'), html);

const csv = rows => {
  if (!Array.isArray(rows) || !rows.length) return '';
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const q = v => { v = Array.isArray(v) ? v.join('; ') : (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return cols.join(',') + '\n' + rows.map(r => cols.map(c => q(r[c])).join(',')).join('\n') + '\n';
};
for (const [k, f] of Object.entries(map)) {
  fs.copyFileSync(path.join(dataDir, f + '.json'), path.join(out, 'data', f + '.json'));
  if (Array.isArray(D[k])) fs.writeFileSync(path.join(out, 'data', f + '.csv'), csv(D[k]));
}
fs.copyFileSync(path.join(root,'proposal/JNPA-Palghar-Youth-Skilling-Proposal.html'), path.join(out,'proposal.html'));
console.log('Built public/index.html', (fs.statSync(path.join(out, 'index.html')).size / 1024).toFixed(0) + ' KB;', Object.keys(map).length, 'datasets;', D.sources.length, 'sources');
