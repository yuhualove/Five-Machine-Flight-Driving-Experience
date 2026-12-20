import * as T from 'three';

export const vec = (x,y,z) => new T.Vector3(x,y,z);
const up = vec(0,1,0);
const cube = new T.BoxGeometry();
const rock = new T.DodecahedronGeometry(1);
const facets = new T.IcosahedronGeometry(1);
const tubes = new Map();
const standard = new T.MeshStandardMaterial({ vertexColors:true, roughness:.77, metalness:.08 });
const transform = new T.Object3D();
const v = new T.Vector3(), normal = new T.Vector3(), tint = new T.Color();
const normalMatrix = new T.Matrix3();

// Assemble rigid, multicolour components once. Each moving piece costs one draw.
export class Parts {
  constructor() {
    this.positions=[]; this.normals=[]; this.colors=[]; this.indices=[];
  }
  add(shape, color, x,y,z, w,h,d, rotation) {
    transform.position.set(x,y,z);
    transform.scale.set(w,h,d);
    if (rotation?.isQuaternion) transform.quaternion.copy(rotation);
    else transform.rotation.set(...(rotation || [0,0,0]));
    transform.updateMatrix();
    const m=transform.matrix;
    normalMatrix.getNormalMatrix(m);
    const {position:p, normal:n}=shape.attributes;
    const base=this.positions.length/3;
    tint.set(color);
    for (let i=0; i<p.count; i++) {
      v.fromBufferAttribute(p,i).applyMatrix4(m);
      normal.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix);
      this.positions.push(v.x,v.y,v.z);
      this.normals.push(normal.x,normal.y,normal.z);
      this.colors.push(tint.r,tint.g,tint.b);
    }
    const index=shape.index;
    for (let i=0;i<(index?.count ?? p.count);i++) this.indices.push(base+(index ? index.getX(i) : i));
    return this;
  }
  box(...args) { return this.add(cube,...args); }
  stone(...args) { return this.add(rock,...args); }
  leaf(...args) { return this.add(facets,...args); }
  tube(color,x,y,z,top,base,height,segments=10,rotation) {
    const key=segments+'/'+(top/base).toFixed(2);
    if (!tubes.has(key)) tubes.set(key,new T.CylinderGeometry(top/base,1,1,segments));
    return this.add(tubes.get(key),color,x,y,z,base,height,base,rotation);
  }
  rod(color,a,b,radius,segments=7,end=radius) {
    const mid=a.clone().lerp(b,.5);
    const q=new T.Quaternion().setFromUnitVectors(up,b.clone().sub(a).normalize());
    return this.tube(color,...mid,end,radius,a.distanceTo(b),segments,q);
  }
  face(color,a,b,c,double=false) {
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const index=this.positions.length/3;
    tint.set(color);
    this.positions.push(...a,...b,...c);
    for(let i=0;i<3;i++){
      this.indices.push(index+i); this.normals.push(...n); this.colors.push(tint.r,tint.g,tint.b);
    }
    if(double) this.face(color,a,c,b);
    return this;
  }
  quad(color,a,b,c,d,double=false) {
    this.face(color,a,b,c,double); this.face(color,c,d,a,double);
    return this;
  }
  mesh(parent,material=standard) {
    const g=new T.BufferGeometry();
    g.setIndex(this.indices);
    for (const [key,values] of [['position',this.positions],['color',this.colors],['normal',this.normals]])
      g.setAttribute(key,new T.Float32BufferAttribute(values,3));
    const mesh=new T.Mesh(g,material);
    if(parent) parent.add(mesh);
    return mesh;
  }
}
