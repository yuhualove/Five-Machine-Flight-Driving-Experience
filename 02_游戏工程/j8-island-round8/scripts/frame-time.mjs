// 直接在普通游玩页测量，固定种子，5 秒预热后 30 秒一轮。
import {chromium} from 'playwright';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {cpus} from 'node:os';
import {createHash} from 'node:crypto';
const file=resolve(process.argv[2]||'../../03_试玩包/歼8海岛战役-第八轮.html');
const browser=await chromium.launch({channel:'chrome'});
const report={cpu:cpus()[0].model,chrome:browser.version(),viewport:[1440,900],dpr:1,headless:true,
  hash:createHash('sha256').update(await readFile(file)).digest('hex'),runs:[]};
try{
 for(let i=0;i<3;i++){
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  page.on('pageerror',e=>console.error(e));
  await page.goto(pathToFileURL(file).href+'?seed=771');
  await page.locator('#start').waitFor();
  await page.waitForTimeout(5000);
  const result=await page.evaluate(async()=>{
    const gl=document.querySelector('canvas').getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown';
    document.querySelector('#start').click();
    const events=[[7000,'Space',true],[9400,'Space',false],[9400,'KeyA',true],[12700,'KeyA',false],
      [19000,'KeyA',true],[19000,'ArrowUp',true],[19550,'ArrowUp',false],[21850,'KeyA',false],
      [24750,'Space',true],[29000,'Space',false],[29000,'ArrowUp',true]];
    const steps=[];
    let t0,prev;
    return new Promise(resolve=>{
      function frame(t){
        t0??=t;
        if(prev!==undefined)steps.push(t-prev);
        prev=t;
        while(events.length&&t-t0>=events[0][0]){
          const [,code,down]=events.shift();
          window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
        }
        if(t-t0<30000)return requestAnimationFrame(frame);
        steps.sort((a,b)=>a-b);
        const pct=p=>+steps[Math.floor(steps.length*p)].toFixed(2);
        resolve({renderer,frames:steps.length,medianFPS:+(1000/pct(.5)).toFixed(1),
          meanFPS:+(1000*steps.length/(t-t0)).toFixed(1),p95ms:pct(.95),maxMs:pct(.999999),
          lastScreen:document.querySelector('#flight').hidden?'地面战况或结算':'飞行',ammo:document.querySelector('#ammo').textContent});
      }
      requestAnimationFrame(frame);
    })
  });
  await page.close();
  report.runs.push(result);
  console.log(result);
  const output = resolve(process.argv[3] || 'artifacts/frames.json');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2));
 }
}finally{await browser.close()}
