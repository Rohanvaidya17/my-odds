import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const root = import.meta.dirname;

/** Writes dist/sw.js with every built file listed, so the app works offline. */
function serviceWorker() {
  return {
    name: 'my-odds-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const pub = ['manifest.webmanifest', ...readdirSync(resolve(root, 'public/icons')).map((f) => 'icons/' + f)];
      const files = ['./', ...built, ...pub];
      const hash = createHash('sha1');
      for (const f of built) { const b = bundle[f]; hash.update(b.type === 'chunk' ? b.code : String(b.source)); }
      const sw = readFileSync(resolve(root, 'src/sw-template.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 10))
        .replace('__PRECACHE__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
  };
}

export default defineConfig({
  base: './', // relative paths, so dist/ works from any folder or host
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [serviceWorker()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        quick: resolve(root, 'quick.html'),
      },
    },
  },
});
