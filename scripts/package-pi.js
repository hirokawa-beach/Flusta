import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lstatSync, mkdirSync, readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const archive = 'dist/fluxer-stat-pi.tar.gz';
// Only package named files. A working tree can contain credentials and live SQLite files.
const files = [
  'install-pi.sh', 'deploy/fluxer-stat.service', 'package.json', 'package-lock.json', '.env.example',
  'src/bot.js', 'src/commands.js', 'src/gateway.js', 'src/stats.js', 'src/cards.js', 'src/icons.js', 'src/fonts.js', 'src/i18n.js',
  'src/schema.sql', 'src/postgres.js', 'src/report.js', 'src/zones.js', 'src/migrate.js',
  'src/jobs.js', 'src/render-worker.js', 'tests/postgres.test.js', 'deploy/fluxer-stat-migrate.service',
  'assets/Flusta.svg', 'assets/Flusta.png', 'assets/Flusta-banner.svg', 'tests/bot.test.js',
  'scripts/demo.js', 'scripts/export-icons.js', 'scripts/package-pi.js',
  'assets/fonts/Inter-Regular.ttf', 'assets/fonts/Inter-Bold.ttf', 'assets/fonts/inter-OFL.txt',
  'assets/fonts/NotoSansJP-Regular.ttf', 'assets/fonts/NotoSansJP-Bold.ttf', 'assets/fonts/notosansjp-OFL.txt',
  'README.md', 'docs/setup.md', 'docs/usage.md',
  'README.en.md', 'docs/setup.en.md', 'docs/usage.en.md',
  'docs/images/en/server.png', 'docs/images/en/member.png', 'docs/images/en/heatmap.png',
  'docs/images/server.png', 'docs/images/member.png', 'docs/images/heatmap.png', '.gitignore', '.gitattributes'
];
for (const file of files) {
  if (!lstatSync(root + file).isFile()) throw Error('Expected a regular file: ' + file);
}
const example = readFileSync(root + '.env.example', 'utf8');
if (example.split(/\r?\n/).filter(line=>line.includes('FLUXER_TOKEN')).join('\n') !== 'FLUXER_TOKEN=') {
  throw Error('Keep FLUXER_TOKEN empty in .env.example');
}
mkdirSync(root + 'dist', {recursive:true});
execFileSync('tar', ['-czf', archive, ...files], { cwd:root, stdio:'inherit' });
console.log(archive);
