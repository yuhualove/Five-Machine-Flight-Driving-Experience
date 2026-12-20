// 样件采用 Y 向上、-Z 向前。每个可动件合成一套顶点色几何。
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
function part(name) {
  const pieces = [];
  function push(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const c = new T.Color(color),
      a = [];
    for (let i = 0; i < g.attributes.position.count; i++) a.push(c.r, c.g, c.b);
    g.setAttribute('color', new T.Float32BufferAttribute(a, 3));
    pieces.push(g);
  }
  return {
    box: (c, x, y, z, w, h, d, ...r) => push(new T.BoxGeometry(w, h, d), c, x, y, z, ...r),
    cylinder: (c, x, y, z, r, t, h, n, ...rot) =>
      push(new T.CylinderGeometry(r, t, h, n), c, x, y, z, ...rot),
    // 倒角矩形截面，按高度给出 [y, 半宽, 半长, 前后偏移, 削角长度]
    shell(c, x, z, rows) {
      const v = [],
        f = [];
      for (const [y, w, d, o = 0, b = 0.1] of rows) {
        for (const [a, h] of [
          [-w + b, -d],
          [w - b, -d],
          [w, -d + b],
          [w, d - b],
          [w - b, d],
          [-w + b, d],
          [-w, d - b],
          [-w, -d + b],
        ])
          v.push(a, y, h + o);
      }
      for (let k = 0; k < rows.length - 1; k++)
        for (let i = 0; i < 8; i++) {
          const a = k * 8 + i,
            b = k * 8 + ((i + 1) % 8);
          f.push(a, a + 8, b, b, a + 8, b + 8);
        }
      const t = 8 * (rows.length - 1);
      for (let i = 1; i < 7; i++) f.push(0, i, i + 1, t, t + i + 1, t + i);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      g.setIndex(f);
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      push(flat, c, x, 0, z);
    },
    finish(material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79, metalness: 0.08 })) {
      const m = new T.Mesh(mergeGeometries(pieces), material);
      m.name = name;
      return m;
    },
    pieces,
  };
}
const iron = 0x343e3d,
  black = 0x1d2423,
  sand = 0xafa68b;
export function armor(aa = true, ally = false) {
  const red = ally ? 0x62cef5 : 0xe5563b,
    green = ally ? 0x52676a : 0x646f59,
    olive = ally ? 0x819193 : 0x899176;
  const hull = part('Hull'),
    top = part('Turret'),
    barrel = part('Gun');
  hull.shell(green, 0, 0, [
    [0.37, 1.65, 2.9, 0, 0.39],
    [1.36, 2.24, 3.1, 0, 0.26],
    [1.93, 2.04, 2.38, 0.36, 0.22],
  ]);
  for (const s of [-1, 1]) {
    hull.shell(black, 2.11 * s, 0, [
      [0.04, 0.55, 2.32, 0, 0.08],
      [0.58, 0.55, 3.06, 0, 0.08],
      [1.28, 0.55, 3.06, 0, 0.08],
    ]);
    for (let i = -2; i <= 2; i++)
      hull.cylinder(iron, s * 2.67, 0.61, i * 1.04, 0.47, 0.47, 0.11, 8, 0, 0, Math.PI / 2);
    hull.box(iron, 2.26 * s, 1.31, 0, 1.03, 0.22, 6.26);
    for (let j = -2; j <= 2; j++)
      hull.box(j === -2 ? olive : green, 2.64 * s, 1.21, j * 1.17, 0.22, 0.76, 1.12, 0, 0, s * 0.12);
    hull.box(sand, 2.24 * s, 1.48, -2.93, 0.44, 0.1, 0.2);
    top.box(iron, s * 1.38, 0.17, 0.58, 0.4, 0.71, 1.39);
    top.box(red, s * 1.59, 0.19, 0.16, 0.045, 0.53, 0.28);
    top.box(olive, s * 1.24, 0.13, -0.76, 0.45, 0.64, 1.11, 0, -s * 0.36, s * 0.14);
  }
  for (let i = 0; i < 5; i++) hull.box(iron, 0, 1.95, 1.77 + i * 0.18, 2.2, 0.05, 0.1);
  top.cylinder(iron, 0, -0.34, 0, 1.28, 1.32, 0.22, 10);
  top.shell(green, 0, 0, [
    [-0.31, 1.37, 1.47, 0.06, 0.43],
    [0.12, 1.56, 1.63, 0.02, 0.56],
    [0.7, 1.24, 1.36, 0.23, 0.37],
  ]);
  top.cylinder(olive, -0.53, 0.78, 0.26, 0.51, 0.52, 0.16, 8);
  top.box(iron, 0.52, 0.83, -0.42, 0.56, 0.32, 0.47);
  top.box(0x81b6b0, 0.52, 0.85, -0.66, 0.43, 0.15, 0.03);
  top.box(iron, 0, 0.17, 1.74, 2.2, 0.61, 0.45);
  if (aa) {
    top.box(black, 0.83, 1.19, 1.04, 0.11, 1.16, 0.12);
    top.box(olive, 0.83, 1.78, 1.04, 1.28, 0.49, 0.19, 0.16);
    top.box(iron, 0.83, 1.77, 0.92, 1.15, 0.35, 0.08, 0.16);
  }
  barrel.box(iron, 0, 0, -0.15, 0.93, 0.57, 0.77);
  barrel.cylinder(green, 0, 0, -1.79, 0.13, 0.19, 3.1, 8, -Math.PI / 2);
  barrel.cylinder(iron, 0, 0, -1.86, 0.21, 0.21, 0.5, 8, -Math.PI / 2);
  barrel.cylinder(black, 0, 0, -3.24, 0.19, 0.19, 0.31, 8, -Math.PI / 2);
  const h = hull.finish(),
    t = top.finish(h.material),
    b = barrel.finish(h.material);
  h.add(t);
  t.position.y = 2.32;
  t.add(b);
  b.position.set(0, 0.34, -1.22);
  return h;
}
export function soldier(ally = false) {
  const red = ally ? 0x62cef5 : 0xe5563b;
  const body = part('Body'),
    cloth = ally ? 0x677879 : 0x777b68,
    vest = ally ? 0x344754 : 0x444c3f,
    pack = 0x6d6753;
  body.shell(cloth, 0, 0, [
    [1.4, 0.46, 0.3, 0, 0.13],
    [2.39, 0.63, 0.36, -0.13, 0.16],
    [2.64, 0.43, 0.26, -0.12, 0.1],
  ]);
  body.box(vest, 0, 2.15, -0.42, 1.05, 0.84, 0.27, 0.11);
  body.box(iron, 0, 1.54, 0, 1.04, 0.22, 0.7);
  body.shell(pack, 0, 0.42, [
    [1.64, 0.4, 0.25, 0, 0.08],
    [2.43, 0.44, 0.3, 0, 0.1],
    [2.61, 0.3, 0.2, 0, 0.08],
  ]);
  body.box(sand, 0, 2.16, 0.73, 0.7, 0.15, 0.04);
  for (let j = -1; j <= 1; j++) body.box(pack, j * 0.32, 1.99, -0.59, 0.28, 0.44, 0.21, 0.13);
  body.cylinder(black, 0, 2.89, -0.21, 0.4, 0.28, 0.64, 7);
  body.box(0x384649, 0, 3.03, -0.56, 0.64, 0.21, 0.14, 0.14);
  body.cylinder(vest, 0, 3.32, -0.16, 0.31, 0.5, 0.38, 8);
  body.box(iron, 0, 3.17, -0.49, 0.85, 0.09, 0.45);
  for (let s of [-1, 1]) {
    body.box(cloth, s * 0.69, 2.24, -0.26, 0.38, 0.77, 0.42, 0.47, 0, s * 0.12);
    body.box(red, s * 0.69, 2.32, -0.21, 0.4, 0.14, 0.44, 0.47, 0, s * 0.12);
    body.box(vest, s * 0.51, 2.12, -0.72, 0.34, 0.34, 0.73, 0.23, s * 0.55);
    body.box(black, s * 0.32, 2.21, -0.99, 0.28, 0.27, 0.29);
  }
  body.box(black, 0.12, 2.32, -0.92, 0.21, 0.22, 1.72, 0, -0.59, 0);
  body.box(iron, 0.18, 2.12, -1.03, 0.18, 0.39, 0.22, 0.24, -0.59, 0);
  body.box(iron, 0, 2.51, -0.82, 0.13, 0.15, 0.28, 0, -0.59, 0);
  const root = body.finish();
  for (let s of [-1, 1]) {
    const leg = part(s < 0 ? 'LeftLeg' : 'RightLeg');
    leg.box(cloth, 0, -0.39, -0.06, 0.43, 0.82, 0.47, 0.16);
    leg.box(vest, 0, -0.75, -0.22, 0.39, 0.34, 0.33, 0.06);
    leg.box(pack, 0, -1.04, -0.02, 0.4, 0.66, 0.41, -0.22);
    leg.box(black, 0, -1.35, -0.08, 0.45, 0.3, 0.68);
    const m = leg.finish(root.material);
    m.position.set(s * 0.32, 1.53, 0);
    m.rotation.x = s * 0.21;
    root.add(m);
  }
  return root;
}
export async function jet(data) {
  const gltf = await new GLTFLoader().parseAsync(
    Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer,
    '',
  );
  const colors = {
    teal: 0x3d5054,
    pearl: 0x9aa7a6,
    bone: 0x677577,
    sky: 0x386372,
    glass: 0x122730,
    mint: 0x33494a,
    steel: 0x445054,
    ink: 0x151c21,
  };
  const paint = part('Hull'),
    glass = part('Canopy'),
    hot = part('Exhaust');
  gltf.scene.getObjectByName('Hull').traverse((m) => {
    if (!m.isMesh) return;
    const k = m.material.name,
      g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const v = g.attributes.position,
      a = [];
    for (let i = 0; i < v.count; i++) {
      const c = new T.Color(colors[k]);
      c.multiplyScalar(0.75 + 0.25 * T.MathUtils.smoothstep(v.getY(i), 1.7, 3.1));
      a.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(a, 3));
    for (const name of Object.keys(g.attributes))
      if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
    (['sky', 'glass'].includes(k) ? glass : ['steel', 'ink'].includes(k) ? hot : paint).pieces.push(g);
  });
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.59, metalness: 0.16 });
  // 样件的涂装以局部坐标生成，最后导出时可烘焙。
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 panelPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanelPos=position;');
    shader.fragmentShader =
      'varying vec3 panelPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float x=abs(panelPos.x),y=panelPos.y,z=panelPos.z;
      float station=abs(fract((z+.53)/2.18)-.5)*2.18;
      vec3 charcoal=vec3(.037,.06,.065);
      if (x<1.01 && y<3.4 && z> -7.2){
        diffuseColor.rgb*=.75+.25*smoothstep(.0,.028,station);
        if(z>5.85)diffuseColor.rgb*=.62;
        if(z>4.5 && z<4.76)diffuseColor.rgb=charcoal;
      }
      if(x>1.03 && z<4.1){
        if(z>3.22)diffuseColor.rgb*=.62;
        if(abs(z-3.22)<.022 || abs(x-2.45)<.019)diffuseColor.rgb*=.32;
        if(x>3.54 && x<3.74)diffuseColor.rgb=charcoal;
        if(x>3.81 && x<3.94)diffuseColor.rgb=vec3(.9,.37,.061);
      }
      if(y>4.02){
        if(z>7.73)diffuseColor.rgb*=.58;
        if(y>5.39)diffuseColor.rgb=charcoal;
        if(y>5.35 && y<5.49)diffuseColor.rgb=vec3(.9,.37,.061);
        float s=z-.73*(y-4.2);
        if(y<5.01 && y>4.4 && (abs(s-5.92)<.095 || abs(s-6.27)<.095))diffuseColor.rgb=charcoal;
      }
    `,
      );
  };
  const h = paint.finish(mat);
  h.add(
    glass.finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.21, metalness: 0.29 })),
    hot.finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.55 })),
  );
  const plane = new T.Group(),
    gear = gltf.scene.getObjectByName('Gear');
  plane.add(h);
  if (gear) {
    gear.visible = false;
    plane.add(gear);
  }
  return plane;
}
