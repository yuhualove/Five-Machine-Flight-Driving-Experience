import * as T from 'three';
import { vehicle,ordnance } from './vehicles.js';

const labels=[
  ['歼-8E','截击机','看细长机身、三角翼和并排的喷口。持续前飞、加减速和压翼转向都是本局的街机设定。'],
  ['蓝军步兵','地面推进','背包和蓝色头盔标出友军。支援他们穿过山路，至少一人进入旗位才有机会获胜。'],
  ['履带坦克','装甲支援','单根长炮管，车身两侧是履带与负重轮。蓝军坦克随队推进，红军坦克守住路口。'],
  ['双管防空车','对空警戒','认准双管炮和车顶雷达。虚线出现时改变航向或高度，避开已经锁定的位置。'],
  ['航空弹','对地投放','弹尾有四片稳定翼。用金色圆圈套住红军后投放，圈越大，覆盖的地面范围越广。'],
];

export function exhibit(renderer,plane,redraw){
  const el=id=>document.getElementById(id);
  const dialog=el('gallery'), pad=el('rotate'), picker=el('picker');
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(35,1,.1,150);
  const stage=new T.Group();
  scene.background=new T.Color(0x142e40);
  const key=new T.DirectionalLight(0xffefda,3.15),rim=new T.DirectionalLight(0x87d6ff,3.57);
  key.position.set(-5,8,6);rim.position.set(4,4,-6);
  scene.add(stage,key,rim,new T.HemisphereLight(0xcbe9ff,0x8f8277,2.17));
  const display=[plane.clone(),vehicle('infantry',true).group,vehicle('tank',true).group,
    vehicle('tank',false,true).group,ordnance()];
  // The live jet belongs to the flight-only layer. The turntable has a separate camera.
  display[0].traverse(n=>n.layers.set(0));
  display[0].getObjectByName('Gear').visible=false;
  const buttons=labels.map(([name],i)=>{
    const button=document.createElement('button');
    button.type='button';button.textContent=name;button.onclick=()=>select(i);
    picker.append(button); return button;
  });
  let current=0, drag=null, idle=true;
  function select(i){
    current=(i+labels.length)%labels.length;
    buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===current)));
    const [name,type,text]=labels[current];
    el('model-title').textContent=name;
    el('model-type').textContent='0'+(current+1)+' / 05   '+type;
    el('model-text').textContent=text;
    const mesh=display[current];
    mesh.position.set(0,0,0);
    const bounds=new T.Box3().setFromObject(mesh);
    mesh.position.sub(bounds.getCenter(new T.Vector3()));
    stage.clear();stage.add(mesh);
    stage.scale.setScalar(7/bounds.getSize(new T.Vector3()).length());
    stage.rotation.set(.23,current===0?2.23:2.54,0,'XYZ'); idle=true;
    redraw();
  }
  el('inspect').onclick=()=>{dialog.showModal();select(0)};
  el('close-gallery').onclick=()=>dialog.close();
  dialog.onclose=()=>{drag=null;redraw()};
  dialog.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();select(current+(e.key==='ArrowRight'?1:-1));
    }
  };
  pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];idle=false};
  pad.onpointermove=e=>{
    if(!drag)return;
    stage.rotation.y+=(e.clientX-drag[0])*.012;
    stage.rotation.x=T.MathUtils.clamp(stage.rotation.x+(e.clientY-drag[1])*.009,-1.43,1.43);
    drag=[e.clientX,e.clientY];redraw();
  };
  pad.onlostpointercapture=()=>{drag=null};
  pad.onkeydown=e=>{
    if(e.key==='a'||e.key==='d'){stage.rotation.y+=e.key==='a'?-.24:.24;idle=false;redraw()}
  };
  return dt=>{
    if(!dialog.open)return false;
    const r=pad.getBoundingClientRect(), w=innerWidth,h=innerHeight;
    const f=Math.max(1,Math.min(r.width,r.height));
    camera.position.z=13;
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(.312*h/f));
    camera.setViewOffset(w,h,w/2-r.x-r.width/2,h/2-r.y-r.height/2,w,h);
    if(idle&&!matchMedia('(prefers-reduced-motion:reduce)').matches)stage.rotation.y+=dt*.195;
    renderer.render(scene,camera);
    pad.dataset.draws=String(renderer.info.render.calls);
    return true;
  };
}
