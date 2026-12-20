import { chromium } from 'playwright';
import { mkdir,writeFile,rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const [dir='新操作',file='../../03_试玩包/歼8海岛战役-第八轮.html',mode='flight7']=process.argv.slice(2);
const out=resolve('artifacts',dir);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({...(process.env.J8_SHELL ? {} : {channel:'chrome'}),headless:true});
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
 const frame=await page.evaluate(()=>Object.fromEntries(['order','speed','heading','ammo','life','hit-loss','toast','progress-label','altitude','route-input','fuel','air-warning','allied-power','enemy-power','aim-text','watch-pct','result-title','result-copy'].map(id=>[id,document.getElementById(id)?.innerText])));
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
 await snap('首页');if(mode==='campaign')await page.waitForTimeout(1300);await click('start');start=Date.now();
 await snap('离舰',.94);
 if(mode==='high7'){
   await down('ArrowUp',2.91);await up('ArrowUp',5.85);await snap('高空散布',6.64);
   await press('Space',7.13);await snap('高空投放',7.52);await snap('高空落点',8.67);
   assert.match(await q('aim-text').innerText(),/散布半径 5[0-5] 米/);
 }else if(mode==='flight7'){
   await snap('低空散布',6.43);await down('Space',7);
   await snap('机腹投放',7.58);await snap('编队命中',8.38);
   await up('Space',9.4);await down('a');await snap('伏兵',10.45);await up('a',12.7);
   await snap('返航',15.1);await down('a',19);await down('ArrowUp');
   await up('ArrowUp',19.55);await snap('补给',20.04);await up('a',21.85);
   await down('Space',24.75);await snap('再次出击',26.3);await up('Space',29);
   await down('ArrowDown',29.2);await q('spectate').waitFor({timeout:9000});await up('ArrowDown');
   await snap('观战');await q('result').waitFor({timeout:45000});await snap('战果');
   assert.match(await q('result-title').innerText(),/友军夺取山顶/);
   assert.match(await q('stat-sorties').innerText(),/2/);
 }else if(mode==='flight6'||mode==='survive6'){
   await snap('进场',6.6);
   await down('Space',7.25);await snap('机腹投放',7.41);await snap('下落',7.72);await snap('命中',8.28);
   await up('Space',9.4);await down('a');await snap('左转',10.4);await up('a',12.7);
   await snap('返航',15);await snap('进圈',18.5);
   await down('a',19);await down('ArrowUp');await snap('补给',19.55);
   await up('ArrowUp',21.5);await up('a',21.85);await snap('高空',23.35);
   await down('Space',24.2);await snap('再次出击',25.2);await snap('支援',27.3);await up('Space',28.6);
   if(mode==='flight6'){
     await down('ArrowDown',28.85);
     await q('spectate').waitFor({timeout:10000});await up('ArrowDown');
     await page.waitForTimeout(820);await snap('观战');
   }
   await q('result').waitFor({timeout:55000});await page.waitForTimeout(700);await snap('战果');
   console.log('出击次数',await q('stat-sorties').innerText(),'压制',await q('stat-removed').innerText());
   await page.waitForTimeout(1200);
 }else if(mode==='steer6'){
   await down('w',3.7);await snap('加速',4.65);await up('w',4.9);
   await down('s');await snap('减速',5.98);await up('s',6.17);
   await press('Space',7.42);await snap('脱离',7.58);await snap('下落',7.85);
   await down('d',8);await snap('右转',8.9);await up('d',9.3);
   await down('ArrowUp');await down('a',9.8);await snap('左转',10.7);await up('a',11.3);
   await up('ArrowUp',12.4);await snap('高空',13);await down('ArrowDown',13.3);
   await up('ArrowDown',17.4);await snap('低空',17.85);await press('Escape');await snap('暂停',18.4);
 }else if(mode==='campaign'){
   const timeline=[
    [2.66,'+ArrowUp','+w'],[4.6,'@进场'],[5.3,'+d'],[5.7,'-w'],[5.8,'+Space'],[6.2,'-ArrowUp'],
    [7.3,'@首轮投放'],[8.45,'@支援'],[8.9,'-d'],[9.1,'+ArrowDown','+s','+a'],
    [10.75,'@返航'],[11.4,'-Space'],[11.8,'-ArrowDown'],[12.8,'-a'],[13.4,'-s'],
    [13.5,'+ArrowUp','+w'],[14.1,'@补给'],[14.8,'+d'],[15.8,'-ArrowUp'],[17,'+Space'],
    [18.5,'-d'],[19,'-w'],[19.7,'@再次出击'],[21.55,'@压制山顶'],[22,'-Space','+ArrowDown'],
   ];
   for(const [t,...actions] of timeline){
     await wait(t);
     for(const action of actions){
       const key=action.slice(1);
       if(action[0]==='@')await snap(key);
       else if(action[0]==='+')await down(key);
       else await up(key);
     }
   }
   await q('spectate').waitFor({timeout:9000});await up('ArrowDown');
   await page.waitForTimeout(820);await snap('观战');
   await q('result').waitFor({timeout:48000});await page.waitForTimeout(700);await snap('战果');
   console.log('出击次数',await q('stat-sorties').innerText(),'压制',await q('stat-removed').innerText());
   await page.waitForTimeout(1700);
 }else if(mode==='altitude'){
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
 await writeFile(resolve(out,'操作记录.json'),JSON.stringify({file,log,errors},null,2));await page.close();await rename(await page.video().path(),resolve(out,'实机.webm'));await browser.close();
 assert.deepEqual(errors,[]);
}
