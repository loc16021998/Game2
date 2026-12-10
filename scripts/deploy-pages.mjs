// Đưa bản build (dist/) lên nhánh gh-pages → GitHub Pages.
// Dùng: npm run deploy   (đã build trước đó bằng npm run build)
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';

const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });
const out = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

if (!existsSync('dist/index.html')) {
  console.error('Chưa có dist/ — chạy "npm run build" trước.');
  process.exit(1);
}
// Chặn đưa nhầm bản có công cụ debug lên cho người chơi
const leaked = readdirSync('dist/assets').filter((f) => f.endsWith('.js') && readFileSync(`dist/assets/${f}`, 'utf8').includes('Bảng debug'));
if (leaked.length) {
  console.error(`dist/ có công cụ debug (${leaked.join(', ')}) — chạy lại "npm run build" (không dùng build:debug).`);
  process.exit(1);
}
const remote = out('git remote get-url origin');
const rev = out('git rev-parse --short HEAD');

writeFileSync('dist/.nojekyll', ''); // không để Jekyll xử lý file
rmSync('dist/.git', { recursive: true, force: true });
run('git init -q -b gh-pages', 'dist');
run('git add -A', 'dist');
run(`git -c user.name="${out('git config user.name')}" -c user.email="${out('git config user.email')}" commit -q -m "Deploy ${rev}"`, 'dist');
run(`git push -f "${remote}" gh-pages`, 'dist');
rmSync('dist/.git', { recursive: true, force: true });
console.log('\n✓ Đã đẩy lên gh-pages. Link: https://loc16021998.github.io/Game2/');
