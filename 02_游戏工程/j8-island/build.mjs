import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ? resolve(process.argv[2]) : resolve(folder,'../../03_试玩包/歼8海岛战役.html');
const [html, css, jet, license] = await Promise.all([
  readFile(resolve(folder,'src/index.html'),'utf8'),
  readFile(resolve(folder,'src/styles.css'),'utf8'),
  readFile(resolve(folder,'assets/j8.glb')),
  readFile(resolve(folder,'node_modules/three/LICENSE'),'utf8'),
]);
const bundled = await build({
  absWorkingDir: folder,
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  legalComments: 'none',
  write: false,
  define: { __J8_ASSET__: JSON.stringify(jet.toString('base64')) },
  target: ['chrome109','firefox115','safari16.4'],
});
const script = bundled.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const content = html
  .replace('<!--STYLE-->',() => `<style>\n${css}\n</style>`)
  .replace('<!--SCRIPT-->',() => `<!-- Three.js \n${license.trim()}\n-->\n<script>\n${script}\n</script>`);
await mkdir(dirname(out),{ recursive: true });
await writeFile(out,content);
console.log(`${out} (${Math.round(Buffer.byteLength(content) / 1024)} KiB)`);
