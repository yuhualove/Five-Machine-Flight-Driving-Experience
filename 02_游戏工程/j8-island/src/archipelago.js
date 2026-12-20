import * as T from 'three';
import {Parts,vec} from './geometry.js';
import {MAP_SCALE,ground,terrainHeight,route,seeded,createGame} from './sim.js';

const earth=0x94664b, ivory=0xffedd0, tile=0xcd5734, slate=0x33465a;
const colors=[0x145346,0x1a7052,0x41834a,0x6d9d41,0x237056];
const facets=new T.IcosahedronGeometry(1);
const trunk=new T.CylinderGeometry(.15,.39,1,6);
const matte=new T.MeshStandardMaterial({roughness:1});
const mat=new T.Matrix4(), pivot=new T.Object3D(), tint=new T.Color();

function scatter(scene,geometry,plants){
  const mesh=new T.InstancedMesh(geometry,matte,plants.length);
  plants.forEach(([x,y,z,w,h,d,c,a=0,tilt=0],i)=>{
    pivot.position.set(x,y,z); pivot.scale.set(w,h,d);
    pivot.rotation.set(tilt,a,tilt*.51);
    pivot.updateMatrix(); mat.copy(pivot.matrix);
    mesh.setMatrixAt(i,mat);mesh.setColorAt(i,tint.setHex(c));
  });
  mesh.castShadow=true; mesh.receiveShadow=true;
  scene.add(mesh);
}

function palm(b,x,y,z,h,rand){
  const mid=vec(x+.074*h,y+h*.65,z), top=vec(x+.19*h,y+h,z);
  b.rod(earth,vec(x,y-.56,z),mid,h*.045,6,h*.028);
  b.rod(0xb18753,mid,top,h*.029,6,h*.022);
  for(let i=0;i<8;i++){
    const a=i*.7854+rand()*.3, len=h*(.34+rand()*.34);
    const v=vec(Math.sin(a),0,Math.cos(a)), side=vec(v.z,0,-v.x).multiplyScalar(.129*len);
    const crown=top.clone().addScaledVector(v,len*.51);crown.y+=h*(i%2?.04:.14);
    const tip=top.clone().addScaledVector(v,len);tip.y-=h*(i%2?.26:.09);
    const l=crown.clone().add(side),r=crown.clone().sub(side);
    l.y-=len*.081; r.y-=len*.081;
    b.quad(i%2?0x1a7552:0x4c962f,top,l,tip,crown,true);
    b.quad(i%2?0x518a3b:0x8cbc3a,top,crown,tip,r,true);
  }
}

function village(b,x,z,scale,roof){
  x*=MAP_SCALE; z*=MAP_SCALE;
  const y=ground(x,z), w=4*scale, h=4.7*scale,d=3.4*scale;
  b.box(ivory,x,y+h*.32,z,w*2,h*1.38,d*2);
  b.box(slate,x,y+h*.374,z+d,.43*w,.775*h,.23);
  for(const s of [-1,1]){
    b.box(0x285669,x+w*.62*s,y+h*.559,z+d,1.4*scale,1.25*scale,.16);
    b.box(slate,x+w*s,y+h*.581,z,.19,1.32*scale,3.69*scale);
    b.box(roof,x+w*.554*s,y+h*1.134,z,w*1.31,.39,d*2.27,[0,0,-s*.43]);
    b.face(ivory,vec(x-w,y+h,z+s*d),vec(x,y+h*1.389,z+s*d),vec(x+w,y+h,z+s*d),true);
  }
  b.box(earth,x+1.91*scale,y+h*1.24,z-d*.58,.813*scale,2.081*scale,1.146*scale);
}

function lighthouse(b,x,z){
  x*=MAP_SCALE; z*=MAP_SCALE;
  const y=ground(x,z);
  b.tube(slate,x,y+.65,z,6.49,7.305,4.46,12);
  for(let i=0;i<5;i++){
    b.tube(i%2?tile:ivory,x,y+5+i*4.23,z,4.08-.42*i,4.5-.42*i,4.23,14);
    b.box(slate,x,y+5+i*4.23,z+4.24-i*.42,.77,1.87,.29);
  }
  b.tube(slate,x,y+24.27,z,3.86,3.86,.67,16);
  b.tube(0xffb941,x,y+26.53,z,2.26,2.26,4,12);
  b.tube(tile,x,y+29.95,z,.24,3.35,2.85,14);
  for(let i=0;i<12;i++){
    const dx=Math.sin(i*.5236), dz=Math.cos(i*.5236);
    b.box(slate,x+2.22*dx,y+26.5,z+2.22*dz,.25,4,.25);
    b.box(ivory,x+3.59*dx,y+25.219,z+3.59*dz,.149,1.43,.149);
    b.box(slate,x+3.59*dx,y+25.95,z+3.59*dz,1.98,.167,.167,[0,i*.5236,0]);
  }
}

function port(b,x,z){
  x*=MAP_SCALE; z*=MAP_SCALE;
  for(let k=0;k<18;k++){
    b.box(k%3?0xbd8857:0x996745,x,2.143,z+k*2.19,9,.69,2.10);
    if(k%3===0) for(const s of [-1,1])b.tube(earth,x+s*4.41,1.06,z+k*2.19,.34,.36,4.5,7);
  }
  for(let k=-1;k<=1;k++){
    b.box([tile,slate,0x398cb2][k+1],x+k*5.81,1.045,z+49,4.286,2.44,12.862);
    b.box(ivory,x+k*5.81,2.69,z+48,3.47,1.548,5.294);
    b.box(slate,x+k*5.81,3.329,z+48,3.5,.569,5.35);
    b.box(ivory,x+k*5.81,3.72,z+48,3.774,.274,5.49);
    b.rod(earth,vec(x+k*5.81,3.69,z+48),vec(x+k*5.81,7,z+48),.127);
  }
}

export function landscape(scene){
  const b=new Parts(),rand=seeded(245),crowns=[],trunks=[],stones=[],tufts=[];
  const guards=createGame().enemies;
  // A stand of broadleaf trees shares its geometry, including on the satellite islets.
  for(let n=0;n<18000;n++){
    const x=(rand()-.5)*936, z=rand()*669-476, y=terrainHeight(x*MAP_SCALE,z*MAP_SCALE);
    if(y<-.8)continue;
    const t=(x+151)/270, valley=Math.abs(z-route(t).z/MAP_SCALE);
    const dist=Math.hypot(x-119,z+102);
    const road=t>-.12&&t<1.13&&valley<46;
    const away=!road&&dist>35&&!guards.some(u=>(u.x/MAP_SCALE-x)**2+(u.z/MAP_SCALE-z)**2<96)&&Math.hypot(x-148,z-63)>32&&Math.hypot(x+112,z-98)>27;
    const f=Math.sin(x*.072-z*.056)+Math.cos(z*.129+x*.021)+Math.sin(x*.101+z*.048);
    const scale=.68+rand()*1.25, yaw=rand()*6.28;
    const wx=x*MAP_SCALE, wz=z*MAP_SCALE;
    if(away&&y>5&&f>-.39&&crowns.length<4500){
      const h=scale*(3.29+rand()*3.641);
      trunks.push([wx,y+h*.28-.51,wz,scale,h*.77,scale,earth,yaw]);
      crowns.push([wx,y+h*.781,wz,h*.58,h*.51,h*.594,colors[n%3],yaw]);
      crowns.push([wx-h*.123,y+h*.991,wz,h*.481,h*.42,h*.459,colors[1+n%4],yaw+.8]);
      crowns.push([wx+h*.379,y+h*.722,wz+.261*h,h*.422,h*.359,h*.37,colors[(1+n)%4],yaw]);
    }else if(y>1.58&&y<5.8&&away&&n<4600){
      palm(b,wx,y,wz,6.52*scale,rand);
    }else if(away&&((y<3.84&&f>.15)||(f<-.99&&y>12))){
      const h=scale*(1.45+rand()*3.91);
      stones.push([wx,y-.24,wz,h*1.34,h*.83,h,n%2?0x686c63:0x8c8373,yaw,.143]);
      if(y>9)stones.push([wx,y+h*.39,wz,h*.99,h*.764,h*.9,0x999182,yaw,.128]);
    }else if(y>3.94&&n%2===1&&valley>6){
      tufts.push([wx,y+.13,wz,1.055*scale,.498*scale,scale,colors[n%5],yaw]);
    }
  }
  scatter(scene,trunk,trunks);scatter(scene,facets,crowns);scatter(scene,facets,stones);scatter(scene,facets,tufts);
  lighthouse(b,148,63);
  village(b,162,58,.92,tile);village(b,139,72,1.081,slate);
  for(const [x,z] of [[-145,97],[-130,98],[-113,92],[-158,86],[-125,109],[42,84],[59,81],[31,72],[69,73],[62,96],[86,86],[-83,-98],[-101,-94]]){
    if(ground(x,z)>2.65)village(b,x,z,.785+rand()*.48,rand()<.69?tile:slate);
  }
  for(const x of [-113,58]){
    let z=80;
    while(z<230&&ground(x,z)>2)z++;
    port(b,x,z-3);
  }
  // Summit radar, painted service buildings and barricades.
  const rx=138*MAP_SCALE, rz=-130*MAP_SCALE, y=ground(rx,rz);
  b.tube(slate,rx,y+2,rz,5.52,6.58,10,10);
  b.tube(ivory,rx,y+9,rz,4.95,4.95,5.59,12);
  b.tube(0x297485,rx,y+10,rz,5.046,5.046,1.01,12);
  b.stone(0xe6efe8,rx,y+15.66,rz,7.1,7.1,7.1);
  for(const i of [.12,.28,.459,.63,.759,.941]){
    for(const s of [-1,1]){
      const {x,z}=route(i,s*17);
      for(let k=-2;k<=2;k++){
        const xx=x+k*1.212,zz=z+k*1.49;
        b.box(k%2?0x8b7255:0xa18d6c,xx,ground(xx,zz)+.397,zz,1.054,1.459,2.01,[0,.692,0]);
      }
    }
  }
  const mesh=b.mesh(scene);
  mesh.castShadow=true;mesh.receiveShadow=true;
}

// Three contiguous strips make tire tracks follow the simulation's ground surface.
export function tracks(scene){
  const b=new Parts();
  function point(i,j){
    const t=i/148, {x,z}=route(t,-8+8*Math.sin(t*14)+j*(3.17+Math.cos(t*6)*.51));
    return vec(x,ground(x,z)+.167,z);
  }
  const edges=[-1,-.69,-.34,.34,.69,1];
  for(let i=-13;i<150;i++)for(let k=1;k<edges.length;k++){
    const a=edges[k-1],d=edges[k];
    b.quad(k%2?0xbf965f:0xe3bd7c,point(i,a),point(i,d),point(i+1,d),point(i+1,a),true);
  }
  b.mesh(scene).receiveShadow=true;
}
