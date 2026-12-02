/**
 * Build one gallery demo into a portable folder: node demos/_gallery/build.mjs <demo>
 * → dist/<demo>/ (index.html + main.js, relative paths).
 *
 * Unlike scripts/run-demo.mjs this never rewrites the root index.html: it writes
 * a shell demos/<demo>/index.html (gitignored by the repo's demos/*\/index.html
 * rule) and builds with that directory as the vite root.
 */
import { build } from 'vite';
import { writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const demo = process.argv[2];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'demos', demo ?? '');
if (!demo || !existsSync(path.join(dir, 'main.ts'))) {
  console.error('usage: node demos/_gallery/build.mjs <demo>');
  process.exit(1);
}
const title = process.argv[3] ?? demo;
writeFileSync(path.join(dir, 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>body { margin: 0; overflow: hidden; background: #f7f5f0; }</style>
</head>
<body>
  <script type="module" src="./main.ts"></script>
</body>
</html>
`);

await build({
  configFile: false,
  root: dir,
  base: './',
  logLevel: 'warn',
  resolve: { alias: { '@': path.join(root, 'src') } },
  build: {
    outDir: path.join(root, 'dist', demo),
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: { output: { entryFileNames: 'main.js', chunkFileNames: '[name].js', assetFileNames: '[name].[ext]' } },
  },
});
console.log(`built dist/${demo}`);
