import * as T from 'three';
import {Parts,vec} from './geometry.js';

const pearl=0xdee7e5, flank=0xacbfc8, panel=0x8297a2, seam=0x4d6674;
const navy=0x193549, ink=0x112333, vermilion=0xe74320, amber=0xffae33;
const AZ=[Math.PI/2,0,0];

// Stations run from nose to exhaust. The model is an illustration in game units.
function loft(part,rows,paint,cx=0,segments=24){
  const point=([z,y,w,h],i)=>vec(cx+w*Math.cos(i*2*Math.PI/segments),y+h*Math.sin(i*2*Math.PI/segments),z);
  for(let i=1;i<rows.length;i++) for(let n=0;n<segments;n++){
    const a=rows[i-1], b=rows[i], c=paint(i,n);
    part.quad(c,point(a,n),point(a,n+1),point(b,n+1),point(b,n));
  }
}

function wing(b,s,tail){
  const station=tail?[[.55,4.91,8.17,.139],[2.7,7.36,8.67,.081],[2.96,7.65,8.73,.066],[3.17,7.91,8.79,.046]]:
    [[.64,-2.85,3.99,.19],[1.46,-1.72,4,.159],[2.97,.43,4,.117],[3.86,1.69,4,.086],[4.23,2.21,4,.081],[4.77,2.96,4,.044]];
  const at=(i,t,h=1)=>{const [x,z0,z1,r]=station[i];return vec(s*x,2.16+r*h+(tail?-.11:0),z0+(z1-z0)*t)};
  const fractions=[0,.058,.26,.69,.71,.94,1], heights=[.02,.64,1,.6,.59,.22,.06];
  for(let i=1;i<station.length;i++)for(let k=1;k<fractions.length;k++){
    const pos=(row,j,sign)=>at(row,fractions[j],sign*heights[j]);
    const end=i===station.length-1;
    for(const sign of [1,-1]){
      const c=end?vermilion:k===4?seam:k===1?panel:k===5?flank:sign<0?flank:pearl;
      b.quad(c,pos(i-1,k-1,sign),pos(i,k-1,sign),pos(i,k,sign),pos(i-1,k,sign),true);
    }
  }
  for(let i=1;i<station.length-1;i++){
    for(const [a,d,ha,hd] of [[.062,.26,.7,1.04],[.26,.7,1.04,.63],[.71,.96,.63,.22]])
      b.rod(panel,at(i,a,ha),at(i,d,hd),.013,4);
  }
  if(tail) return;
  b.rod(navy,vec(4.77*s,2.16,2.47),vec(4.77*s,2.16,4.21),.066);
  b.rod(s>0?0x32eaba:0xff3924,vec(4.77*s,2.16,2.44),vec(4.77*s,2.16,2.82),.078);
  // A split chevron on each wing, also used by the hangar UI.
  const mark=(x,z)=>vec(x*s,2.305-(x-2.55)*.033-(z-2)*.042,z);
  for(const dx of [0,.24])
    b.quad(dx?vermilion:navy,mark(2.38+dx,1.41),mark(2.55+dx,1.41),mark(3.21+dx,2.43),mark(3.04+dx,2.43),true);
  for(const x of [2.06,3.49]){
    const z=x>3?2.23:1.07;
    b.box(panel,x*s,1.895,z+.34,.18,.52,1.71);
    b.tube(flank,x*s,1.572,z,.142,.156,2.81,10,AZ);
    b.tube(navy,x*s,1.572,z-1.662,.156,.014,.52,10,AZ);
    b.tube(amber,x*s,1.572,z-1.21,.161,.161,.116,10,AZ);
    for(const n of [-1,1]) b.box(seam,x*s+n*.174,1.572,z+1.15,.28,.04,.461);
  }
}

export function interceptor(source){
  const root=new T.Group(), b=new Parts(), glass=new Parts();
  root.name='J-8 / 海岛涂装';
  const gear=source.getObjectByName('Gear');
  if(gear)root.add(gear);
  const hull=[[-9.75,2.38,.008,.008],[-9.09,2.38,.284,.265],[-8.11,2.38,.571,.538],
    [-7.25,2.38,.692,.683],[-7.16,2.38,.694,.691],[-6.72,2.38,.713,.734],
    [-5.7,2.38,.753,.777],[-4.1,2.38,.808,.851],[-3.55,2.38,.841,.89],
    [-2.15,2.38,.98,.938],[-.06,2.38,1.047,.931],[1.6,2.38,1.093,.92],
    [3.72,2.38,1.045,.854],[5.76,2.38,.987,.779],[7.48,2.38,.934,.636],[8.27,2.38,.824,.451]];
  loft(b,hull,(i,n)=>i<=3?navy:i===4?seam:i===15?panel:n>=12?flank:pearl);
  b.rod(panel,vec(0,2.38,-10.55),vec(0,2.38,-9.45),.017,8,.059);
  for(const i of [5,8,10,12,13,14]){
    const [z,y,w,h]=hull[i];
    loft(b,[[z-.015,y,w+.012,h+.012],[z+.015,y,w+.012,h+.012]],()=>panel);
  }
  loft(b,[[-4.91,3,.472,.38],[-3.17,3.044,.51,.534],[-.7,3.058,.448,.386],[2.14,3.114,.31,.188],[4.75,3,.131,.095]],()=>flank);
  const canopy=[[-6.78,2.953,.148,.128],[-6.18,3.054,.441,.39],[-5.52,3.117,.526,.581],
    [-5.44,3.117,.527,.581],[-4.91,3.17,.54,.644],[-4.16,3.165,.496,.568],[-4.064,3.165,.503,.583],[-3.27,3.113,.429,.407]];
  loft(glass,canopy,(i,n)=>i===3||i===6?navy:n===6||n===7?0x91c5dc:n<12?0x2274a0:0x0b2e49);
  for(const s of [-1,1]){
    wing(b,s,false); wing(b,s,true);
    b.rod(navy,vec(s*.449,3.02,-6.31),vec(s*.55,3.11,-4.055),.058);
    b.rod(vermilion,vec(s*.704,2.642,-6.94),vec(s*.806,2.734,-4.669),.053);
    b.rod(amber,vec(s*.713,2.52,-6.94),vec(s*.798,2.61,-4.669),.026);
    // Intake ramp and shaded inlet.
    loft(b,[[-3.984,2.317,.457,.659],[-3.86,2.317,.471,.676],[-2.57,2.317,.5,.705],[.64,2.317,.349,.531],[2.11,2.317,.232,.299]],
      (i,n)=>i===1?seam:n>11?panel:flank,s*.889,16);
    b.tube(ink,s*.889,2.317,-3.955,.456,.454,.071,16,AZ);
    b.stone(ink,s*.907,2.317,-3.973,.46,.67,.058);
    b.box(pearl,s*.858,2.315,-4.019,.066,1.26,.292);
    for(let k=0;k<5;k++)b.box(seam,s*1.376,2.444,-3.53+k*.134,.034,.267,.046,[.28,0,0]);
    b.rod(panel,vec(s*.671,3.014,-2.59),vec(s*.698,3.024,3.86),.029);
    // Paired exhausts with petal rings.
    const x=s*.492;
    for(const [z,w,r,col] of [[7.84,.885,.535,seam],[8.244,.235,.541,0x667583],[8.624,.624,.469,ink],[8.931,.029,.37,0xa44a24]])
      b.tube(col,x,2.38,z,r,r,w,20,AZ);
    for(let i=0;i<18;i++){
      const a=i*Math.PI/9;
      b.box(i%2?panel:seam,x+.479*Math.sin(a),2.38+.479*Math.cos(a),8.545,.144,.052,.565,[0,0,-a]);
    }
    const fin=(y,z)=>vec(s*(.155-.031*(y-3)),y,z);
    b.quad(pearl,fin(2.96,2.851),fin(5.77,6.42),fin(5.77,8.18),fin(2.96,8.373),true);
    
    const stripe=(y,z)=>fin(y,z).add(vec(.017*s,0,0));
    b.quad(vermilion,stripe(4.035,4.26),stripe(4.597,4.966),stripe(4.597,8.26),stripe(4.035,8.303),true);
    b.quad(amber,stripe(4.665,5.1),stripe(4.778,5.238),stripe(4.778,8.24),stripe(4.665,8.24),true);
    b.quad(navy,stripe(4.798,5.21),stripe(5.872,6.526),stripe(5.872,8.186),stripe(4.798,8.24),true);
    b.rod(pearl,vec(s*.1,5.176,6.754),vec(s*.1,5.536,7.395),.051);
    b.rod(pearl,vec(s*.1,5.536,7.395),vec(s*.1,5.166,7.24),.051);
    b.rod(seam,vec(s*.149,3.353,7.493),vec(s*.071,5.797,7.762),.019);
  }
  b.rod(navy,vec(0,5.87,6.415),vec(0,5.87,8.267),.103);
  b.rod(panel,vec(0,3,2.804),vec(0,5.837,6.46),.13);
  b.rod(flank,vec(0,3.094,8.301),vec(0,5.837,8.14),.087);
  b.mesh(root,new T.MeshStandardMaterial({vertexColors:true,roughness:.51,metalness:.19}));
  glass.mesh(root,new T.MeshPhysicalMaterial({vertexColors:true,roughness:.16,clearcoat:1,clearcoatRoughness:.14}));
  return root;
}
