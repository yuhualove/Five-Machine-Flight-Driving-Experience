import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = dirname(fileURLToPath(import.meta.url));
const classic = process.argv.includes('--classic');
const destination = process.argv.slice(2).find(arg=>arg!=='--classic');
const out = destination ? resolve(destination) : resolve(folder,classic
  ? '../../03_试玩包/歼8海岛战役-第八轮-提案同款.html'
  : '../../03_试玩包/歼8海岛战役-第八轮.html');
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
  // 两套规则共享渲染器，构建时仅打入所选模拟代码。
  plugins: classic ? [{name:'classic',setup(ctx){
    ctx.onResolve({filter:/^\.\/sim\.js$/},()=>({path:resolve(folder,'test/classic/sim.js')}));
  }}] : [],
  minify: true,
  format: 'iife',
  legalComments: 'none',
  write: false,
  define: { __FORMATION__: String(!classic), __J8_ASSET__: JSON.stringify(jet.toString('base64')) },
  target: ['chrome109','firefox115','safari16.4'],
});
const script = bundled.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const content = html.replace('<!--BRIEF-->',classic ?
  '用黄圈覆盖红色目标。升高可扩大覆盖范围。' :
  '黄圈内随机落弹，低飞更准。橙圈为爆炸区，半径 20 米。')
  .replace('<!--STYLE-->',() => `<style>\n${css}\n</style>`)
  .replace('<!--SCRIPT-->',() => `<!-- Three.js \n${license.trim()}\n-->\n<script>\n${script}\n</script>`);
await mkdir(dirname(out),{ recursive: true });
await writeFile(out,content);
console.log(`${out} (${Math.round(Buffer.byteLength(content) / 1024)} KiB)`);
