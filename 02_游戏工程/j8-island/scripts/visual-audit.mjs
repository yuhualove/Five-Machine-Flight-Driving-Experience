// 从项目根目录运行 node scripts/visual-audit.mjs [输出目录]。不改发布页。
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {mkdtemp, mkdir, rm, writeFile, readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const dir=resolve(process.argv[2]||'artifacts/audit');
await mkdir(dir,{recursive:true});
const temp=await mkdtemp(resolve(tmpdir(),'j8-'));
const html=resolve(temp,'game.html');
execFileSync(process.execPath,['build.mjs',html,...(process.argv.includes('--classic')?['--classic']:[])]);
const bytes=await readFile(html);
const browser=await chromium.launch({channel:'chrome',headless:true});
const report={chrome:browser.version(),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),frames:[],errors:[]};
try{
for(const [width,height,phone] of [[1440,900,false],[844,390,true],[390,844,true]]){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:phone});
 page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())});
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())) report.errors.push(r.url())});
 await page.addInitScript(()=>{
   const p=WebGL2RenderingContext.prototype;
   window.sample={calls:0,triangles:0};
   for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
     const orig=p[name];
     p[name]=function(...args){
       window.sample.calls++;
       const n=args[name.includes('Elements')?1:2],k=name.endsWith('Instanced')?args.at(-1):1;
       if(args[0]===this.TRIANGLES)window.sample.triangles+=n*k/3;
       return orig.apply(this,args);
     }
   }
 });
 await page.goto(pathToFileURL(html).href+'?verify=1');
 await page.waitForFunction(()=>window.j8Verify);
 async function capture(name,seconds){
   const result=await page.evaluate(s=>{
     if(s){window.sample={calls:0,triangles:0}; j8Verify.advance(s,false)}
     const g=j8Verify.read();
     return {...window.sample,mode:g.mode,sec:+g.time.toFixed(2),removed:g.removed,life:g.player.life,inset:!!document.getElementById('battle-view').getClientRects().length};
   },seconds);
   const file=width+'-'+name+'.jpg';
   report.frames.push({file,...result});
   await page.screenshot({path:resolve(dir,file),quality:91,animations:'disabled'});
 }
 if(!phone) await capture('title',0);
 await page.locator('#start').click();
 if(!phone){await capture('deck',.7);await capture('coast',4.8)}
 await capture('aim',phone?7.85:2.35);
 if(!phone){
    const style=await page.addStyleTag({content:'body > :not(#scene){visibility:hidden!important}'});
    await page.screenshot({path:resolve(dir,'clean.jpg'),quality:95});
    await style.evaluate(e=>e.remove());
    await writeFile(resolve(dir,'state.json'),JSON.stringify(await page.evaluate(()=>j8Verify.read())));
 }
 await page.keyboard.press('Space');await capture('impact',.85);
 if(!phone){
   await page.keyboard.down('ArrowDown');await capture('observe',3.5);
 }
 await page.close();
}
console.log(report);
await writeFile(resolve(dir,'audit.json'),JSON.stringify(report,null,2));
if(report.errors.length)process.exitCode=1;
}finally{await browser.close();await rm(temp,{recursive:true,force:true})}
