import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/**
 * Sinh dist/sw.js từ pwa/sw.src.js khi build:
 *  - __VERSION__   = hash nội dung toàn bộ bundle + public → đổi code là đổi cache, không kẹt bản cũ.
 *  - __PRECACHE__  = danh sách file cần cache sẵn (shell + asset build + icon/manifest).
 */
export function swPlugin(): Plugin {
  let config: ResolvedConfig;
  const listPublic = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? listPublic(p) : [p];
    });

  return {
    name: 'flap-roast-sw',
    apply: 'build',
    enforce: 'post', // chạy sau plugin HTML để index.html đã có trong bundle
    configResolved(c) {
      config = c;
    },
    generateBundle(_opts, bundle) {
      const hash = createHash('sha256');
      const files: string[] = [];
      for (const [name, item] of Object.entries(bundle)) {
        if (name.endsWith('.map')) continue;
        files.push(name);
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      const pubDir = config.publicDir;
      const pub = pubDir ? listPublic(pubDir).map((p) => relative(pubDir, p).replaceAll('\\', '/')) : [];
      for (const f of pub) {
        files.push(f);
        hash.update(f);
        hash.update(readFileSync(join(pubDir, f)));
      }
      // og-image chỉ cho máy chủ mạng xã hội đọc → không cache sẵn trên máy người chơi
      const precache = ['./', ...files.filter((f) => f !== 'sw.js' && !f.startsWith('og-image')).sort().map((f) => './' + f)];
      const version = hash.digest('hex').slice(0, 10);
      const src = readFileSync(resolve(config.root, 'pwa/sw.src.js'), 'utf8')
        .replace("const VERSION = '__VERSION__';", `const VERSION = '${version}';`)
        .replace('const PRECACHE = __PRECACHE__;', `const PRECACHE = ${JSON.stringify(precache, null, 2)};`);
      if (src.includes('__VERSION__;') || src.includes('= __PRECACHE__')) this.error('sw.src.js: không thay được placeholder');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
      this.info?.(`sw.js v${version} · precache ${precache.length} files`);
    },
  };
}
