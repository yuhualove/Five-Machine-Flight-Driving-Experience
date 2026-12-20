import * as T from 'three';
import {Parts,vec} from './geometry.js';

const iron=0x263242, rubber=0x1c2330, steel=0x627380, bronze=0xfabb62, lens=0x8ceeff;
const AX=[0,0,Math.PI/2], AZ=[Math.PI/2,0,0];
const blue={paint:0x2072b4, pale:0x6ad9ff, dark:0x183555, cloth:0x365777, accent:0x34e2ff};
const red={paint:0xc43624, pale:0xff8048, dark:0x612d31, cloth:0x853e32, accent:0xff4527};
const templates=new Map();

function infantry(p) {
  const body=new Parts(), leg=new Parts();
  // Boots, kneepads, webbing and field pack. The hip joints stay independent.
  leg.tube(p.cloth,0,-.45,0,.31,.26,.9,7);
  leg.box(rubber,0,-1.10,.02,.5,.58,.56);
  leg.box(p.dark,0,-1.34,-.13,.55,.36,.83);
  leg.box(rubber,0,-1.51,-.14,.57,.09,.86);
  leg.stone(steel,0,-.78,-.245,.22,.28,.14);
  body.tube(p.paint,0,2.14,0,.69,.52,1.24,8).box(p.dark,0,1.64,0,1.22,.25,.87);
  body.box(p.cloth,0,2.23,.61,1.02,1.14,.57).box(p.dark,0,2.63,.69,1.12,.31,.65);
  body.box(p.pale,0,2.26,.91,.74,.13,.04);
  body.box(p.dark,0,2.21,-.46,.97,.75,.3);
  for(const s of [-1,1]){
    body.box(p.cloth,s*.35,2.28,-.57,.15,1,.14,[0,0,s*-.12]);
    body.box(p.paint,s*.26,1.96,-.63,.4,.38,.24);
    body.stone(p.paint,s*.73,2.55,-.02,.36,.4,.38);
    body.box(p.pale,s*.988,2.51,-.04,.07,.2,.34);
    const elbow=vec(s*.84,2.07,s>0?-.42:-.62),hand=s>0?vec(.45,2.34,-.81):vec(.19,2.32,-1.37);
    body.rod(p.cloth,vec(s*.72,2.53,.02),elbow,.252);
    body.rod(p.paint,elbow,hand,.22,7,.17);
    body.stone(rubber,...hand,.198,.19,.206);
  }
  body.tube(iron,0,2.79,0,.47,.52,.24);
  body.stone(0xf8b582,0,3.13,-.085,.49,.46,.49);
  body.stone(p.dark,0,2.99,-.26,.47,.28,.36);
  body.stone(rubber,0,3.23,-.38,.53,.235,.27);
  body.box(0x276589,0,3.24,-.6,.72,.192,.13);
  body.box(lens,-.13,3.30,-.67,.4,.045,.02);
  body.stone(p.paint,0,3.56,.01,.68,.505,.66);
  body.tube(p.dark,0,3.39,-.045,.615,.688,.135,10);
  body.box(p.pale,0,3.85,.01,.145,.092,.74);
  for(const s of [-1,1]) body.tube(iron,s*.52,3.18,0,.19,.19,.16,8,AX);
  body.rod(iron,vec(.57,2.55,-.22),vec(.075,2.55,-1.85),.137);
  body.rod(steel,vec(.078,2.55,-1.84),vec(-.108,2.55,-2.45),.072);
  body.rod(rubber,vec(-.08,2.55,-2.36),vec(-.148,2.55,-2.59),.109);
  body.box(iron,.27,2.29,-1.09,.19,.5,.24,[.25,0,0]);
  body.box(iron,.31,2.735,-1.04,.19,.2,.34).box(bronze,.31,2.74,-.865,.13,.13,.04);
  return {body:body.mesh(),leg:leg.mesh()};
}

function armor(p,aa) {
  const body=new Parts(), turret=new Parts(), gun=new Parts();
  for(const s of [-1,1]){
    const x=s*2.03;
    body.box(rubber,x,.81,0,1.16,1.33,5.43);
    for(const z of [-2.58,-1.55,-.52,.52,1.55,2.58]){
      body.tube(rubber,x,.76,z,.612,.612,1.23,12,AX);
      body.tube(steel,x+s*.656,.76,z,.459,.459,.106,10,AX);
      body.tube(p.dark,x+s*.72,.76,z,.325,.325,.081,9,AX);
      body.tube(0xa6b1ab,x+s*.78,.76,z,.15,.15,.09,8,AX);
    }
    for(let i=-6;i<=6;i++){
      body.box(iron,x,.124,i*.438,1.275,.178,.362);
      body.box(iron,x,1.39,i*.438,1.275,.178,.362);
    }
    for(const f of [-1,1]) for(let i=-2;i<=2;i++){
      const a=i*.587;
      body.box(iron,x,.765+Math.sin(a)*.642,f*(2.58+Math.cos(a)*.642),1.28,.32,.154,[-f*a,0,0]);
    }
    body.box(p.dark,x,1.58,0,1.44,.23,6.48);
    for(let i=-2;i<=2;i++) body.box(i===-1?p.pale:p.paint,s*2.29,1.746,i*1.139,.963,.55,1.075,[0,0,-s*.16]);
    body.box(bronze,x,1.71,-3.22,.494,.26,.18);
    body.box(0xff4528,x,1.75,3.22,.414,.18,.154);
  }
  body.box(p.dark,0,1.29,.12,3.79,1.176,5.98);
  body.box(p.paint,0,1.91,.28,3.79,.69,5.46);
  body.box(p.paint,0,1.796,-2.693,3.866,.526,1.725,[-.52,0,0]);
  for(let i=-3;i<=3;i++) body.box(iron,i*.31,2.28,2.39,.142,.09,.94);
  body.tube(iron,0,2.238,0,1.66,1.68,.25,12);
  turret.tube(p.paint,0,.478,0,1.57,1.92,1.08,8,[0,.3927,0]);
  turret.tube(p.pale,0,.945,0,1.548,1.664,.155,8,[0,.3927,0]);
  turret.tube(p.dark,0,.999,0,1.458,1.492,.129,8,[0,.3927,0]);
  turret.tube(steel,-.68,1.14,.466,.53,.58,.23,10);
  turret.tube(p.paint,-.68,1.299,.466,.55,.55,.142);
  turret.box(iron,0,1.24,-.765,.897,.405,.433).box(lens,0,1.24,-.99,.661,.193,.06);
  turret.box(p.cloth,0,.525,1.8,2.181,.792,.53);
  for(const s of [-1,1]){
    turret.box(p.paint,s*1.52,.486,-.33,.57,.73,1.22,[0,s*-.11,s*.21]);
    turret.box(p.pale,s*1.826,.493,-.32,.07,.37,.68,[0,s*-.11,s*.21]);
  }
  turret.rod(iron,vec(.94,.91,1.04),vec(.94,3.32,1.29),.055,5,.028);
  if(aa){
    turret.tube(iron,0,1.675,1.18,.116,.208,1.42);
    turret.box(steel,0,2.31,1.18,2.3,1.12,.24,[.29,0,0]);
    turret.box(p.pale,0,2.336,1.039,2.13,.887,.07,[.29,0,0]);
    for(let i=-3;i<=3;i++) turret.box(p.dark,i*.31,2.345,1.004,.07,.925,.087,[.29,0,0]);
  }
  for(const x of aa?[-.59,.59]:[0]){
    gun.box(p.cloth,x,0,-.26,aa?.71:1.071,.841,1.26);
    gun.tube(iron,x,0,-2.03,.155,.183,3.32,10,AZ);
    gun.tube(p.paint,x,0,-1.231,.299,.228,1.216,10,AZ);
    gun.tube(steel,x,0,-3.58,.24,.24,.689,10,AZ);
    gun.tube(rubber,x,0,-3.943,.174,.174,.072,10,AZ);
    gun.tube(p.pale,x,0,-3.37,.253,.253,.108,10,AZ);
  }
  return {body:body.mesh(),turret:turret.mesh(),gun:gun.mesh()};
}

export function vehicle(kind,ally,aa=false){
  const p=ally?blue:red, key=[kind,ally,aa].join('/');
  if(!templates.has(key)) templates.set(key,kind==='tank'?armor(p,aa):infantry(p));
  const t=templates.get(key), group=new T.Group(), body=t.body.clone();
  group.add(body);
  if(t.leg){
    const leftLeg=t.leg.clone(), rightLeg=t.leg.clone();
    leftLeg.position.set(-.344,1.584,.04); rightLeg.position.set(.344,1.584,.04);
    group.add(leftLeg,rightLeg);
    return {group,body,leftLeg,rightLeg};
  }
  const turret=t.turret.clone(),gun=t.gun.clone();
  turret.position.y=2.32; gun.position.set(0,.531,-1.17);
  group.add(turret);turret.add(gun);
  return {group,body,turret,gun};
}

// Local +Y is the direction of travel.
export function ordnance(shell=false) {
  const b=new Parts();
  const size=shell?.33:.465;
  const color=shell?0xe36239:0x384957;
  b.tube(color,0,0,0,size,size,1.96,12);
  b.tube(shell?0xffde8b:0x738b94,0,1.38,0,.055,size,.815,12);
  b.tube(color,0,-1.23,0,size,.212,.524,12);
  for(const y of [-.759,.793]) b.tube(bronze,0,y,0,size+.014,size+.014,.146,12);
  for(let i=0;i<4;i++){
    const r=i*Math.PI/2;
    b.box(steel,.396*Math.sin(r),-1.258,.396*Math.cos(r),.072,.639,.62,[0,r,0]);
  }
  return b.mesh();
}
