import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lstatSync, readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const archive = 'fluxer-stat-pi.tar.gz';
// Only package named files. A working tree can contain credentials and live SQLite files.
const files = [
  'install-pi.sh', 'fluxer-stat.service', 'package.json', 'package-lock.json', '.env.example',
  'bot.js', 'commands.js', 'gateway.js', 'stats.js', 'cards.js', 'icons.js', 'fonts.js',
  'Flusta.svg', 'Flusta.png', 'bot.test.js', 'demo.js', 'export-icons.js', 'scripts/package-pi.js',
  'fonts/Inter-Regular.ttf', 'fonts/Inter-Bold.ttf', 'fonts/inter-OFL.txt',
  'fonts/NotoSansJP-Regular.ttf', 'fonts/NotoSansJP-Bold.ttf', 'fonts/notosansjp-OFL.txt',
  'README.md', 'docs/setup.md', 'docs/usage.md',
  'docs/images/server.png', 'docs/images/member.png', 'docs/images/heatmap.png', '.gitignore', '.gitattributes'
];
for (const file of files) {
  if (!lstatSync(root + file).isFile()) throw Error('Expected a regular file: ' + file);
}
const example = readFileSync(root + '.env.example', 'utf8');
if (example.split(/\r?\n/).filter(line=>line.includes('FLUXER_TOKEN')).join('\n') !== 'FLUXER_TOKEN=') {
  throw Error('Keep FLUXER_TOKEN empty in .env.example');
}
execFileSync('tar', ['-czf', archive, ...files], { cwd:root, stdio:'inherit' });
console.log(archive);
