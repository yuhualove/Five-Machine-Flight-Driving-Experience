import { chromium } from 'playwright';
import { mkdir,writeFile,rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const [dir='新操作',file='../../03_试玩包/歼8海岛战役.html',mode='fly']=process.argv.slice(2);
const out=resolve('artifacts',dir);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--window-size=1440,1000']});
const size={width:1280,height:720};
const page=await browser.newPage({viewport:size,recordVideo:{dir:out,size}});
const errors=[],log=[];
page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text().slice(0,180))});
const q=id=>page.locator('#'+id);
const click=async id=>{await q(id).click({timeout:4000});await page.mouse.move(3,3)};
let start=Date.now();
const wait=async seconds=>page.waitForTimeout(Math.max(0,seconds*1000-(Date.now()-start)));
const snap=async(name,t=0)=>{
 await wait(t);
 const frame=await page.evaluate(()=>Object.fromEntries(['order','ammo','life','toast','progress-label','altitude','route-input','fuel','air-warning','allied-power','enemy-power','aim-text','watch-pct','result-title','result-copy'].map(id=>[id,document.getElementById(id)?.innerText])));
 log.push({name,t:(Date.now()-start)/1000,...frame});
 console.log(name,frame.order,frame.altitude,frame.ammo,frame.life,frame['allied-power'],frame['enemy-power'],frame['aim-text']?.replaceAll('\n',' '),frame['result-title']);
 await page.screenshot({path:resolve(out,name+'.jpg'),quality:92,timeout:5000});
};
const down=async (k,t=0)=>{await wait(t);await page.keyboard.down(k)};
const up=async(k,t=0)=>{await wait(t);await page.keyboard.up(k)};
const press=async(k,t=0)=>{await wait(t);await page.keyboard.press(k)};
try{
 await page.goto(file.startsWith('http')?file:pathToFileURL(resolve(file)).href);
 await q('start').waitFor({timeout:6000});
 await snap('首页');await click('start');start=Date.now();
 await snap('离舰',.94);
 if(mode==='altitude'){
   await snap('悬停',3.7);await down('ArrowUp',4);await up('ArrowUp',6.1);await snap('高空',6.9);
   await down('ArrowDown',7.2);await up('ArrowDown',10.45);await snap('低空',11.3);
   await down('w');await down('d');await up('d',12.3);await up('w',13.1);await snap('接敌',13.6);
   await press('Space');await down('a');await snap('锁定',13.95);await up('a',14.3);await snap('落点',14.6);
   await down('s');await up('s',16.7);await snap('撤离',17.3);
 }else{
   await down('w',1.6);await up('w',4.91);await down('d',4.94);
   if(mode==='stay'||mode==='dodge'){
     await q('air-warning').waitFor({timeout:4000});await up('d');start=Date.now();await snap('蓄力',.35);await snap('预警',1.14);
     if(mode==='dodge')await down('a',1.5);await snap('来弹',1.92);await up('a',2.18);
     await snap('判定',2.54);await snap('结果',3.1);
     assert.equal(await q('life').innerText(),mode==='stay'?'84':'100');
   }else{
     await snap('接敌',5.7);await up('d',6.45);await snap('准星',6.98);
     await press('Space',7.25);await down('d',7.28);await up('d',7.78);
     await snap('命中',8.04);await press('Space',8.35);await snap('跟进',9.15);
     await down('ArrowUp',9.47);await up('ArrowUp',11.3);await snap('高空',11.77);
     await down('ArrowDown',12.15);await up('ArrowDown',14.5);await snap('低空',15.15);
     await down('a',15.45);await down('s',16.1);await up('a',17.7);await up('s',18.6);
     await snap('返航',19.2);await press('Escape');await page.waitForTimeout(350);await snap('暂停');await click('resume');
     await down('ArrowDown');await q('spectate').waitFor({timeout:6000});await up('ArrowDown');await page.waitForTimeout(1250);await snap('观战');
     await click('watch-speed');await page.waitForTimeout(900);await snap('跟随');
     if(mode==='end'){await q('result').waitFor({timeout:40000});await snap('结算');await click('replay')}
     else {await click('watch-pause');await click('restart')}
     await page.waitForTimeout(650);await snap('重开');
   }
 }
}finally{
 await page.close();await rename(await page.video().path(),resolve(out,'实机.webm'));await browser.close();
 await writeFile(resolve(out,'操作记录.json'),JSON.stringify({file,log,errors},null,2));assert.deepEqual(errors,[]);
}
