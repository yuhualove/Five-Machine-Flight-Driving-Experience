import { exhibit } from './exhibit.js';
import { interceptor } from './interceptor.js';
import { vehicle,ordnance } from './vehicles.js';
import { landscape,tracks } from './archipelago.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { MAP_SCALE, HOME, SUMMIT, clamp, ground, terrainHeight, route, seeded, bombTarget, needsResupply } from './sim.js';

const smooth = (value) => value * value * (3 - 2 * value);
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const tint = (color) => new THREE.Color(color);
const matte = (color, roughness = 0.91) => new THREE.MeshStandardMaterial({ color, roughness });
const flat = (color) => new THREE.MeshBasicMaterial({ color });
const block = new THREE.BoxGeometry(1, 1, 1);
const tetra = new THREE.TetrahedronGeometry(1, 0);
const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
const smokeGeometry = new THREE.IcosahedronGeometry(1, 1);
const unitMarkerGeometry = new THREE.OctahedronGeometry(.42,0);
const deck = 6.85;

function box(group, material, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(block, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  group.add(mesh);
  return mesh;
}

export async function loadPlane(base64) {
  const raw = atob(base64);
  const data = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index++) data[index] = raw.charCodeAt(index);
  const gltf = await new GLTFLoader().parseAsync(data.buffer, '');
  const plane = gltf.scene;
  plane.traverse(object => {
    if (object.name === 'Gear') object.visible = false;
    if (object.isMesh) {
      object.frustumCulled = false;
      if (object.material) object.material.envMapIntensity = 0.45;
    }
  });
  return interceptor(plane);
}

function backdrop(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1360 * MAP_SCALE, 28, 15), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sun: { value: V(-0.65, 0.35, -0.67).normalize() } },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 vDirection;
      uniform vec3 sun;
      float hash21(vec2 p) {
        vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float skyNoise(vec2 p) {
        vec2 f=fract(p); f=f*f*(3.-2.*f);
        vec2 k=floor(p);
        return mix(mix(hash21(k),hash21(k+vec2(1,0)),f.x),
                   mix(hash21(k+vec2(0,1)),hash21(k+1.),f.x),f.y);
      }
      void main() {
        vec3 direction = normalize(vDirection);
        float elevation = max(0., direction.y);
        vec3 horizon = vec3(.628, .799, .853);
        vec3 upper = vec3(.007,.146,.396);
        vec3 color = mix(horizon, upper, smoothstep(-.041, .19, elevation));
        vec2 uv=vec2(direction.x*5.8+direction.z*1.1,elevation*13.5);
        float n=skyNoise(uv)+.43*skyNoise(uv*2.6)+.23*skyNoise(uv*6.4);
        float clouds=smoothstep(.79,1.39,n)*smoothstep(.012,.105,elevation);
        color=mix(color,vec3(1.19,1.09,.96),clouds*.76);
        float scatter = pow(max(dot(direction, sun), 0.), 11.);
        color += vec3(.28, .17, .07) * scatter;
        color += vec3(.5, .39, .23) * smoothstep(.99945, .99975, dot(direction, sun));
        color = mix(color, vec3(.629,.799,.853), smoothstep(-.26, -.015, -direction.y) * .25);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.renderOrder = -10;
  scene.add(sky);

  const oceanUniforms = { clock: { value: 0 } };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2800 * MAP_SCALE, 2800 * MAP_SCALE, 1, 1), new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float clock;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float shore(vec2 r, vec2 aspect) {
        vec2 p = r / aspect;
        float a = atan(p.y,p.x);
        return length(p) - .075 * sin(5. * a + .5) - .055 * cos(3. * a - .7) - .026 * sin(11. * a);
      }
      void main() {
        vec2 p = vWorld.xz / ${MAP_SCALE.toFixed(3)};
        float depth = shore(p - vec2(7.,-20.), vec2(241.,177.));
        depth = min(depth, shore(p - vec2(-392.,-112.),vec2(57.,35.)));
        depth = min(depth, shore(p - vec2(384.,51.),vec2(59.,36.)));
        depth = min(depth, shore(p - vec2(300.,-307.),vec2(90.,48.)));
        depth = min(depth, shore(p - vec2(-317.,-380.),vec2(115.,41.)));
        float d = length(cameraPosition - vWorld) / ${MAP_SCALE.toFixed(3)};
        float detail = 1. - smoothstep(275., 800., d);
        float ripples = sin(p.x * .11 + p.y * .32 + clock * 1.8
             + sin(p.x * .043 + p.y * .032 + clock * .24) * 2.2);
        float grains = hash(floor(vec2(p.x * .09, p.y * 1.13)));
        float wave = pow(max(0., ripples), 8.) * max(.03, grains - .31);
        float longWave = sin(p.x * .031 - p.y * .059 + clock * .31) * .5 + .5;
        vec3 abyss = vec3(.003, .066, .172);
        vec3 mid = vec3(.003,.188,.303);
        vec3 shallow = vec3(.021,.587,.517);
        vec3 base = mix(mid, abyss, smoothstep(1.05,1.93,depth));
        base = mix(shallow, base, smoothstep(.99,1.298,depth+longWave*.045));
        float swell = sin(.24*p.x+sin(p.y*.18+clock)+.221*p.y-clock*.7);
        float chop = sin(.68*p.y+sin(p.x*.27+clock)*1.3+clock*.52);
        float sunPath = pow(max(dot(normalize(cameraPosition-vWorld),normalize(vec3(.65,.35,.67))),0.),12.);
        float crests = smoothstep(1.46,1.98,chop + swell)*detail;
        base += vec3(.025,.064,.063)*(swell*.49+chop*.31);
        base += vec3(1.,.87,.57)*(sunPath*crests*.315+sunPath*.093);
        base += vec3(.051,.173,.178)*crests;
        float surf = .004*swell + .009 * sin(clock * 1.3 + p.x * .13 + p.y * .16);
        float foam = (1. - smoothstep(.004,.016,abs(depth - 1.011 - surf))) * (.65 + .35 * ripples);
        foam += (1. - smoothstep(.001,.007,abs(depth - 1.031 - surf * 1.7))) * .24;
        float glitter = max(0., wave - .2) * smoothstep(.2, .98, longWave);
        base += vec3(.098,.17,.174) * (.21 * longWave + wave * detail);
        base += vec3(.26,.29,.24) * glitter * detail;
        base = mix(base, vec3(.61,.81,.79), clamp(foam*.96+crests*(1.-smoothstep(1.,1.092,depth)),0.,1.));
        vec3 color = mix(base, vec3(.629,.799,.853), 1. - exp(-d * d * .00000132));
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);
  return { sky, oceanUniforms };
}

function addTerrain(scene) {
  const positions = [];
  const colors = [];
  const sample = (i, j) => {
    const x = i * 4 + (j % 2) * 1.1 + .67 * Math.sin(i * 11 + j * 7.3);
    const z = j * 4 + .74 * Math.sin(i * 13.3 - j * 9);
    return [x * MAP_SCALE, terrainHeight(x * MAP_SCALE, z * MAP_SCALE), z * MAP_SCALE];
  };
  const grassA = tint(0x549147);
  const grassB = tint(0x96ae4f);
  const grassShade = tint(0x236849);
  const sand = tint(0xeec887);
  const stone = tint(0x796f65);
  const baked = tint(0x9a8354);
  const tri = (a, b, c, noise) => {
    if (Math.max(a[1], b[1], c[1]) < -2.8) return;
    const high = (a[1] + b[1] + c[1]) / 3;
    const tilt = Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]);
    const x = (a[0] + b[0] + c[0]) / 3;
    const z = (a[2] + b[2] + c[2]) / 3;
    const swath = Math.sin(x * 0.025 + Math.sin(z * 0.036) * 1.6) * 0.5 + 0.5;
    const color = grassA.clone().lerp(grassB, swath * .79);
    color.lerp(grassShade, clamp((19 - z) / 140, 0, 0.4));
    color.lerp(stone, clamp((tilt - 1.1) * 0.253 + (high - 45) * .019, 0, .76));
    color.lerp(baked, clamp((noise - .1) * .32, 0, .2));
    color.lerp(sand, 1 - smooth(clamp((high - 1.66 + (noise - .5)) / 4, 0, 1)));
    color.multiplyScalar(.841 + .213 * noise);
    positions.push(...a, ...b, ...c);
    colors.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
  };
  const random = seeded(11);
  for (let j = -116; j < 49; j++) {
    for (let i = -126; i < 122; i++) {
      const a = sample(i,j);
      const b = sample(i + 1,j);
      const c = sample(i,j + 1);
      const d = sample(i + 1,j + 1);
      if (j % 2) {
        tri(a,c,b,random());
        tri(b,c,d,random());
      } else {
        tri(a,c,d,random());
        tri(a,d,b,random());
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const field=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  field.receiveShadow=true;
  scene.add(field);
  tracks(scene);
}

function polygon(group, material, outline, y) {
  const shape = new THREE.Shape();
  shape.moveTo(...outline[0]);
  for (const point of outline.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  mesh.material.side = THREE.DoubleSide;
  group.add(mesh);
  return mesh;
}

function addCarrier(scene) {
  const carrier = new THREE.Group();
  carrier.scale.set(MAP_SCALE,1,MAP_SCALE);
  carrier.position.set(HOME.x, 0, HOME.z);
  scene.add(carrier);
  const outline = [[-12,79],[13,79],[18,53],[22,7],[19,-53],[13,-71],[8,-86],[-5,-91],[-15,-81],[-19,-55],[-23,-3],[-20,29]];
  const lower = outline.map(([x,z]) => [x * .78,z * .94]);
  const hull = [];
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    const a = [outline[i][0],6.82,outline[i][1]];
    const b = [outline[j][0],6.82,outline[j][1]];
    const c = [lower[i][0],-1,lower[i][1]];
    const d = [lower[j][0],-1,lower[j][1]];
    hull.push(...a,...b,...c,...c,...b,...d);
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position',new THREE.Float32BufferAttribute(hull,3));
  shell.computeVertexNormals();
  const grey = matte(0x344e59);
  grey.side = THREE.DoubleSide;
  carrier.add(new THREE.Mesh(shell,grey));
  polygon(carrier,matte(0x555f60),outline,deck);
  const white = matte(0xece4c5);
  const amber = matte(0xf1b866);
  const side = matte(0x717f80);
  const windows = matte(0x274d59, .4);
  const lamp = flat(0xffcc66);
  const aqua = flat(0x8efafa);
  for (let z = -69; z < 69; z += 9) box(carrier,white,-.7,deck + .06,z,.31,.06,4.5);
  for (let z = -65; z < 70; z += 7) {
    const width = z < -53 ? 10 : z > 42 ? 11.9 : 14.3;
    box(carrier,z % 2 === 0 ? lamp : aqua,-width,deck + .08,z,.56,.14,.73);
    box(carrier,lamp,width,deck + .075,z,.56,.14,.73);
  }
  box(carrier,amber,-7.75,deck + .047,-1,.27,.05,119);
  box(carrier,white,7.5,deck + .047,-6,.17,.05,109);
  for (let i = 0; i < 11; i++) {
    box(carrier,white,-7.4 + i * 1.47,deck + .05,69,.56,.06,4);
    box(carrier,amber,-7.4 + i * 1.47,deck + .05,-69,.53,.06,3);
  }
  box(carrier,side,15.7,deck + 2.3,20,5.1,4.6,18);
  box(carrier,grey,15.3,deck + 5.5,19.5,6.1,1.8,13.2);
  box(carrier,windows,15.3,deck + 6.35,19.5,6.14,1.31,13.23);
  box(carrier,side,15.35,deck + 7.3,19.6,6.7,.72,13.8);
  box(carrier,grey,16.1,deck + 11.1,21,.44,7.6,.61);
  box(carrier,side,16.1,deck + 14.1,20.8,4.28,.25,3.15);
  box(carrier,side,16.1,deck + 12.9,21,3.92,.18,.25);
  box(carrier,lamp,16.1,deck + 15.15,21,.33,.48,.33);
  box(carrier,side,15.6,deck + 3.7,-4,3.4,3.1,7.8);
  for (const z of [-42,-26,42,56]) box(carrier,grey,13,deck + .38,z,1.5,.69,1.2);
  for (let i = 0; i < 14; i++) {
    const wake = box(carrier, new THREE.MeshBasicMaterial({ color: 0x93d6d3, transparent: true, opacity: .15 + (i % 4) * .033 }),
      (i % 2 === 0 ? -1 : 1) * (11 + i * .9), .08, 77 + i * 4.4, .25 + (i % 3) * .43, .02, 10.5 + i * 1.4);
    wake.rotation.y = (i % 2 === 0 ? -1 : 1) * -.14;
  }
  return carrier;
}

function addLookout(scene) {
  const random = seeded(149);
  const concrete = matte(0xa6a08c);
  const roof = matte(0x706456);
  const mast = matte(0xf2ddbb);
  const devices = new THREE.Group();
  scene.add(devices);
  for (const [x,z,rotation] of [[142,-123,.54],[135,-110,.54],[127,-123,.3],[81,-90,-.43],[77,-76,-.35],[-103,65,-.2],[-98,51,-.2]]) {
    const site = new THREE.Group();
    site.position.set(x * MAP_SCALE,ground(x * MAP_SCALE,z * MAP_SCALE),z * MAP_SCALE);
    site.rotation.y = rotation;
    devices.add(site);
    const sx = 4 + random() * 3;
    const sz = 4 + random() * 2;
    box(site, concrete,0,1.6,0,sx,3.85,sz);
    box(site,roof,0,3.62,0,sx+.62,.55,sz+.54);
    box(site,roof,0,1.75,sz*.5,.95,2.2,.17);
    if (x > 130) {
      box(site,mast,0,6.4,0,.33,5.5,.33);
      box(site,roof,0,8.45,0,4.8,.27,.23);
      box(site,roof,0,7.65,0,.25,.25,3.43);
    }
  }
  const flag = new THREE.Group();
  flag.scale.setScalar(1.4);
  flag.position.set(SUMMIT.x, ground(SUMMIT.x,SUMMIT.z), SUMMIT.z);
  scene.add(flag);
  box(flag,concrete,0,.55,0,5.1,.95,4.4);
  box(flag,mast,0,5.2,0,.24,10.35,.24);
  const flagFabric=(base)=>{
    const canvas=document.createElement('canvas');
    canvas.width=384;canvas.height=216;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=base;ctx.fillRect(0,0,384,216);
    ctx.fillStyle='#ffba47';ctx.fillRect(0,0,14,216);ctx.fillRect(0,193,384,7);
    ctx.fillStyle='#f1faf8';
    ctx.translate(192,105);
    ctx.fill(new Path2D('M-100 -30H-33L-11 0 0 -56 11 0 33 -30H100L55 11H20L0 54 -20 11H-55Z'));
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({map,toneMapped:false});
  };
  const red=flagFabric('#c0392c'),blue=flagFabric('#116bc0');
  red.side=blue.side=THREE.DoubleSide;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(6.4,3.64,16,3).translate(3.2,0,0),red);
  banner.position.set(0,8.53,0);
  flag.add(banner);
  box(flag,flat(0xffe4ac),0,10.55,0,.57,.41,.57);
  return { flag, banner, red, blue };
}

function radialTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const radial = ctx.createRadialGradient(48,48,0,48,48,48);
  radial.addColorStop(0,'rgba(255,255,255,1)');
  radial.addColorStop(.18,'rgba(255,255,255,.81)');
  radial.addColorStop(.41,'rgba(255,255,255,.34)');
  radial.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0,0,96,96);
  return new THREE.CanvasTexture(canvas);
}

function clouds(scene) {
  const random = seeded(4883);
  const cloudTexture = radialTexture();
  const material = new THREE.SpriteMaterial({ map: cloudTexture, color: 0xffffff, transparent: true,
    opacity: .19, depthWrite: false, fog: false });
  const upperClouds = [[-565,148,-530],[-225,151,-800],[118,155,-830],[460,189,-523],
    [758,160,-126],[-697,192,145],[269,184,455],[529,168,536]];
  for (const [x,y,z] of upperClouds) {
    for (let i = 0; i < 11; i++) {
      const cloud = new THREE.Sprite(material);
      cloud.position.set(x + (random() - .5) * 194,y + (random() - .5) * 21,z + (random() - .5) * 72);
      cloud.position.multiplyScalar(MAP_SCALE);
      cloud.scale.set((70 + random() * 110) * MAP_SCALE,(12 + random() * 15) * MAP_SCALE,1);
      scene.add(cloud);
    }
  }
}

function ring(scene, opacity) {
  const geometry = new THREE.BufferGeometry();
  const vertices = new Float32Array(65 * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.LineBasicMaterial({ color: 0xffda82, transparent: true, opacity, depthWrite: false });
  const line = new THREE.Line(geometry,material);
  line.frustumCulled = false;
  line.renderOrder = 8;
  scene.add(line);
  return line;
}

function placeRing(line,x,z,radius,shelf=0) {
  const positions = line.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const angle = i / (positions.count - 1) * Math.PI * 2;
    const sx = x + radius * Math.sin(angle);
    const sz = z + radius * Math.cos(angle);
    positions.setXYZ(i,sx,Math.max(shelf,ground(sx,sz)) + 1.27,sz);
  }
  positions.needsUpdate = true;
}

function impactOutline(scene, width, height, color, opacity, order) {
  const segments = 64;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array((segments + 1) * 6),3);
  geometry.setAttribute('position',positions.setUsage(THREE.DynamicDrawUsage));
  const faces = [];
  for (let part = 0; part < segments; part++) {
    const i = part * 2;
    faces.push(i,i + 1,i + 2,i + 2,i + 1,i + 3);
  }
  geometry.setIndex(faces);
  const material = new THREE.MeshBasicMaterial({ color, opacity, transparent: true,
    side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false, fog: false });
  const mesh = new THREE.Mesh(geometry,material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  scene.add(mesh);
  return {
    mesh,
    place(x,z,radius,weight = 1) {
      for (let part = 0; part <= segments; part++) {
        const angle = part / segments * Math.PI * 2;
        const sine = Math.sin(angle), cosine = Math.cos(angle);
        for (let side = 0; side <= 1; side++) {
          const edge = radius + weight * width * (side - .5);
          const sx = x + edge * sine, sz = z + edge * cosine;
          positions.setXYZ(part * 2 + side,sx,ground(sx,sz) + height,sz);
        }
      }
      positions.needsUpdate = true;
    },
  };
}

function aimCross(color) {
  const group = new THREE.Group();
  const dark = new THREE.MeshBasicMaterial({ color: 0x17242a, depthTest: false, depthWrite: false,
    toneMapped: false, fog: false, transparent: true });
  const light = dark.clone();
  light.color.setHex(color);
  for (const [material, length, thickness, order] of [[dark,22,4,12],[light,18,2,13]]) {
    for (const rotation of [0,Math.PI / 2]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(length,thickness),material);
      line.rotation.z = rotation;
      line.renderOrder = order;
      group.add(line);
    }
  }
  return { group, dark, light };
}

function unitMaterials(isAlly) {
  const accent = isAlly ? 0x58d9ff : 0xff503d;
  const indicator = flat(accent);
  indicator.toneMapped = false;
  indicator.transparent=true;
  indicator.depthTest=false;
  indicator.depthWrite=false;
  return {accent,indicator,isAlly};
}

function makeUnit(palette, unit, glowTexture) {
  const model=vehicle(unit.kind,palette.isAlly,!!unit.antiAir);
  const {group}=model;
  const {accent,indicator}=palette;
  const infantry=unit.kind==='infantry';
  const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: accent, transparent: true,
    opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  dot.scale.set(5,5,1);
  dot.position.set(0,infantry ? 4.68 : unit.antiAir ? 6.27 : 4.86,0);
  group.add(dot);
  const marker = new THREE.Mesh(unitMarkerGeometry,indicator);
  marker.position.y = dot.position.y;
  marker.renderOrder=7;
  marker.scale.setScalar(infantry ? .81 : 1.14);
  group.add(marker);
  return { ...model, dot, marker };
}

function makeWarning(scene) {
  const points = new Float32Array(21 * 6);
  const geometry = new LineSegmentsGeometry().setPositions(points);
  const buffer = geometry.attributes.instanceStart.data.setUsage(THREE.DynamicDrawUsage);
  const line = new THREE.Group();
  const lock = new THREE.Group();
  for (const [color, width, border, order] of [[0x391820,5.2,3.0,5],[0xff6754,2.4,1.5,6]]) {
    const material = new LineMaterial({ color, linewidth: width, transparent: true, depthWrite: false,
      toneMapped: false, fog: false, depthTest: false });
    const beam = new LineSegments2(geometry,material);
    beam.frustumCulled = false;
    beam.renderOrder = order;
    line.add(beam);
    const arcMaterial = new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false,
      toneMapped: false, fog: false, transparent: true });
    const arc = new THREE.RingGeometry(16 - border * .5,16 + border * .5,10,1,.13,Math.PI / 2 - .26);
    for (let segment = 0; segment < 4; segment++) {
      const ring = new THREE.Mesh(arc,arcMaterial);
      ring.rotation.z = segment * Math.PI / 2;
      ring.renderOrder = order + 1;
      lock.add(ring);
    }
  }
  const pointerGeometry = new THREE.BufferGeometry();
  pointerGeometry.setAttribute('position',new THREE.Float32BufferAttribute([
    -8,-5,0, 5,0,0, -8,5,0, -4,0,0, -8,-5,0, -8,5,0,
  ],3));
  const pointer = new THREE.Mesh(pointerGeometry,new THREE.MeshBasicMaterial({
    color: 0xff8a6d, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    toneMapped: false, fog: false, transparent: true,
  }));
  pointer.renderOrder = 9;
  scene.add(line,lock,pointer);
  return { line, lock, pointer, points, buffer, geometry, projection: V(0,0,0), muzzle: V(0,0,0) };
}

function paintWarning(warning, unit, camera, width, height, animation, charge) {
  const { line, lock, pointer, points, buffer, geometry, projection, muzzle } = warning;
  const { x, y, z } = unit.lock;
  const startY = ground(unit.x,unit.z) + 3.7;
  lock.position.set(x,y + .85,z);
  projection.copy(lock.position).project(camera);
  if (projection.z > 1) projection.negate();
  const upper = width <= 550 ? .47 : .58;
  const right = projection.y < -.35 ? (width <= 550 ? .21 : .65) : .9;
  const clampedX = clamp(projection.x,-.87,right);
  const clampedY = clamp(projection.y,-.48,upper);
  const offscreen = projection.x !== clampedX || projection.y !== clampedY;
  const arrowAngle = Math.atan2((projection.y - clampedY) * height,(projection.x - clampedX) * width);
  if (offscreen) lock.position.set(clampedX,clampedY,.8).unproject(camera);

  muzzle.set(unit.x,startY,unit.z).project(camera);
  if (muzzle.z > 1) muzzle.negate();
  const sourceRight = muzzle.y < -.35 ? (width <= 550 ? .30 : .79) : 1;
  const sourceX = clamp(muzzle.x,-1,sourceRight);
  const sourceY = clamp(muzzle.y,-.61,upper + .16);
  const dx = clampedX - sourceX;
  const dy = clampedY - sourceY;
  const span = Math.hypot(dx * width,dy * height) * .5;
  const count = span < 37 ? 0 : clamp(Math.round(span / 17),2,21);
  const reach = 1 - 18 / Math.max(20,span);
  for (let index = 0; index < count; index++) {
    const start = index / count * reach;
    const end = (index + .58) / count * reach;
    const offset = index * 6;
    projection.set(sourceX + dx * start,sourceY + dy * start,.80).unproject(camera).toArray(points,offset);
    projection.set(sourceX + dx * end,sourceY + dy * end,.80).unproject(camera).toArray(points,offset + 3);
  }
  geometry.instanceCount = count;
  buffer.needsUpdate = true;
  const pulse = .5 + .5 * Math.sin(animation * 15);
  line.children[0].material.opacity = .85;
  line.children[1].material.opacity = .78 + .13 * pulse;
  pointer.visible = offscreen;
  if (offscreen) {
    pointer.position.copy(lock.position);
    faceCamera(pointer,camera,height,1.5);
    pointer.rotateZ(arrowAngle);
    pointer.material.opacity = .85 + .15 * pulse;
  }
  faceCamera(lock,camera,height,1.10 + .36 * (1 - charge) + .14 * pulse);
  lock.children[0].material.opacity = .86;
  lock.children[4].material.opacity = .89 + .11 * pulse;
}

function createEffects(scene, glowTexture) {
  const random = seeded(695);
  const particles = [];
  const rings = [];
  const tracers = [];
  const wrecks = [];
  const landingMarks = [];
  const wreckMaterial = matte(0x493c35);
  const colors = {
    amber: tint(0xffb238), fire: tint(0xf56820), light: tint(0xffe1a0), pale: tint(0xd1ba9a),
    soot: tint(0x373435), ash: tint(0x786958), enemy: tint(0xffa14f), ally: tint(0x6df4ff), warning: tint(0xff593c),
  };
  let shake = 0;
  let pendingHit = null;
  function markLanding(event) {
    const mark = aimCross(event.removed ? 0xffa75a : 0xf3df9b);
    mark.group.position.set(event.x,event.y + 1.35,event.z);
    scene.add(mark.group);
    landingMarks.push({ ...mark, age: 0 });
  }

  function removeMark(mark) {
    scene.remove(mark.group);
    for (const part of mark.group.children) part.geometry.dispose();
    mark.light.dispose();
    mark.dark.dispose();
  }
  function particle(geometry, color, position, speed, scale, growth, duration, visual = 'smoke', strength = 1) {
    const sprite = visual === 'flash';
    const material = sprite
      ? new THREE.SpriteMaterial({ map: glowTexture, transparent: true, color, depthWrite: false, blending: THREE.AdditiveBlending })
      : new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false,
          blending: visual === 'fire' ? THREE.AdditiveBlending : THREE.NormalBlending });
    const mesh = sprite ? new THREE.Sprite(material) : new THREE.Mesh(geometry,material);
    mesh.position.copy(position);
    mesh.scale.setScalar(scale);
    if (!sprite) mesh.rotation.set(random() * 6,random() * 6,random() * 6);
    scene.add(mesh);
    material.opacity = strength;
    particles.push({ mesh, material, speed, scale, growth, duration, age: 0, visual, strength });
  }
  function shock(x,z,radius) {
    const line = ring(scene,.9);
    rings.push({ line, x, z, radius, age: 0 });
  }
  function explosion(event, big) {
    const { x,y,z } = event;
    const scale = big ? 1 : .45;
    const count = big ? 12 : 5;
    const water = y < .5;
    const ash = water ? tint(0xb9dddc) : colors.ash;
    const smoke = water ? tint(0x9ed4da) : colors.soot;
    particle(null,colors.light,V(x,y + 3 * scale,z),V(0,5,0),11 * scale,15 * scale,.27,'flash',.70);
    particle(null,colors.fire,V(x,y + 2 * scale,z),V(0,3,0),16 * scale,18 * scale,.53,'flash',.61);
    for (let i = 0; i < count; i++) {
      const vx = (random() - .5) * 38 * scale;
      const vz = (random() - .5) * 38 * scale;
      const vy = (7 + random() * 32) * scale;
      particle(rockGeometry,i % 3 ? colors.fire : colors.amber,V(x+vx*.07,y+2,z+vz*.07),
        V(vx,vy,vz),(.65+random()*1.55)*scale,2.1*scale,.37+random()*.45,'fire',.72);
      if (i % 2 === 0) particle(smokeGeometry,i % 3 ? smoke : ash,V(x+vx*.24,y+3,z+vz*.24),
        V(vx*.25,(2.4+random()*4.4)*scale,vz*.25),(1.9+random()*2.0)*scale,
        (2.4+random()*3)*scale,3.7+random()*3.6);
      if (i < 12) particle(tetra,i % 3 ? colors.light : colors.fire,V(x,y+3,z),V(vx*1.36,vy+4,vz*1.4),
        (.38+random()*.8)*scale,0,.5+random()*1.3,'debris');
    }
    if (big) {
      for (let i = 0; i < 8; i++) {
        const angle = i / 8 * Math.PI * 2;
        const px = Math.cos(angle) * 8, pz = Math.sin(angle) * 8;
        particle(smokeGeometry,water ? tint(0xd9eeed) : colors.pale,V(x+px,y+2.7,z+pz),
          V(px*.63,1+random()*1.3,pz*.63),2.1,4.5,1.3+random()*1.4,'smoke',.61);
      }
    }
  }

  const tracerPool = [];
  const tracerShape = new THREE.CylinderGeometry(.27,.026,1,6);
  const tracerHead = new THREE.SphereGeometry(.305,7,5);
  const up = V(0,1,0), dir=V(0,0,0);
  function tracer(event) {
    let item = tracerPool.pop();
    if(!item){
      const mesh=new THREE.Mesh(tracerShape,new THREE.MeshBasicMaterial({
        transparent:true,depthWrite:false,toneMapped:false,opacity:.94}));
      const flash=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture,transparent:true,
        depthWrite:false,blending:THREE.AdditiveBlending}));
      const tip=new THREE.Mesh(tracerHead,mesh.material);
      item={mesh,flash,tip,from:V(),to:V(),a:V(),b:V()};
    }
    const {mesh,tip,flash,from,to}=item;
    from.set(event.x,event.y,event.z);to.set(event.toX,event.toY,event.toZ);
    mesh.material.color.copy(colors[event.side]);flash.material.color.copy(colors[event.side]);
    const radius=event.heavy ? 1.42:.686;
    mesh.scale.set(radius,1,radius);tip.scale.setScalar(radius);flash.scale.setScalar(4.78*radius);
    item.life=event.life;item.age=0;
    scene.add(mesh,tip,flash);
    tracers.push(item);
    particle(null,colors[event.side],from,V(0,.3,0),radius*5.3,.4,.093,'flash',.9);
  }

  function recycle(item){
    scene.remove(item.mesh,item.flash,item.tip);
    tracerPool.push(item);
  }

  const remove = (mesh, ownGeometry = false) => {
    scene.remove(mesh);
    mesh.material.dispose();
    if (ownGeometry) mesh.geometry.dispose();
  };

  return {
    feed(events, player) {
      for (const event of events) {
        if (event.type === 'tracer') tracer(event);
        if (event.type === 'airLaunch') {
          const { fromX, fromY, fromZ } = event.shell;
          particle(null,colors.warning,V(fromX,fromY,fromZ),V(0,6,0),5,4,.24,'flash',.83);
        }
        if (event.type === 'airImpact') {
          particle(null,colors.warning,V(event.x,event.y,event.z),V(0,0,0),8,8,.26,'flash',.71);
          particle(smokeGeometry,colors.soot,V(event.x,event.y,event.z),V(0,4,0),2.25,2.7,.64,'smoke',.63);
        }
        if (event.type === 'impact' || event.type === 'death') {
          explosion(event,true);
          shock(event.x,event.z,event.radius || 35);
          const distance = Math.hypot(player.x-event.x,player.z-event.z,(player.y - event.y)*.7);
          shake = Math.max(shake,clamp(1.8 - distance*.008,.14,1.4));
        }
        if (event.type === 'impact') markLanding(event);
        if (event.type === 'impact' && event.removed > 0) {
          pendingHit = { x: event.x, z: event.z, at: player.launch,
            count: event.removed + (pendingHit?.count ?? 0) };
        }
        if (event.type === 'wreck') {
          const infantry = event.kind === 'infantry';
          if (infantry) {
            particle(smokeGeometry,colors.ash,V(event.x,event.y + 1,event.z),V(0,1.2,0),1.3,2,.64,'smoke',.7);
          } else {
            explosion(event,false);
          }
          const wreck = new THREE.Mesh(rockGeometry,wreckMaterial);
          wreck.position.set(event.x,event.y + (infantry ? .22 : .52),event.z);
          if (infantry) wreck.scale.set(1.5,.38,.60);
          else wreck.scale.set(2.23,1.12,2.85);
          wreck.rotation.y = random() * Math.PI;
          scene.add(wreck);
          wrecks.push(wreck);
        }
        if (event.type === 'hurt') shake = Math.max(shake,.94);
      }
    },
    shake() { return shake; },
    takeHit() {
      const hit = pendingHit;
      pendingHit = null;
      return hit;
    },
    clear() {
      for (const item of particles) remove(item.mesh);
      for (const item of rings) remove(item.line,true);
      for (const item of tracers) {
        recycle(item);
      }
      for (const wreck of wrecks) scene.remove(wreck);
      for (const mark of landingMarks) removeMark(mark);
      particles.length = rings.length = tracers.length = wrecks.length = 0;
      landingMarks.length = 0;
      pendingHit = null;
      shake = 0;
    },
    projectMarks(camera, height) {
      for (const mark of landingMarks) faceCamera(mark.group,camera,height,.68);
    },
    update(dt) {
      shake *= Math.exp(-4.5 * dt);
      for (let i = landingMarks.length - 1; i >= 0; i--) {
        const mark = landingMarks[i];
        mark.age += dt;
        if (mark.age >= 2) {
          removeMark(mark);
          landingMarks.splice(i,1);
        } else {
          mark.light.opacity = 1 - smooth(clamp((mark.age - .65) / 1.35,0,1));
          mark.dark.opacity = mark.light.opacity;
        }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const item = particles[i];
        item.age += dt;
        const time = item.age / item.duration;
        if (time >= 1) {
          remove(item.mesh);
          particles.splice(i,1);
          continue;
        }
        if (item.visual === 'debris') item.speed.y -= dt * 37;
        item.mesh.position.addScaledVector(item.speed,dt);
        item.mesh.rotation.y += dt * .84;
        item.mesh.rotation.x += dt * .57;
        item.mesh.scale.setScalar(item.scale+item.growth*time);
        const fog = item.visual === 'smoke';
        item.material.opacity = item.strength * (fog ? .72 : 1) * (1 - Math.pow(time,fog ? 1.9 : .63));
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const item = rings[i];
        item.age += dt;
        if (item.age > .83) {
          remove(item.line,true);
          rings.splice(i,1);
          continue;
        }
        const time = item.age / .83;
        item.line.material.opacity = .9 * (1-time);
        placeRing(item.line,item.x,item.z,item.radius * Math.sqrt(time) + 1);
      }
      for (let i = tracers.length - 1; i >= 0; i--) {
        const item = tracers[i];
        item.age += dt;
        if (item.age > item.life) {
          recycle(item);
          tracers.splice(i,1);
          continue;
        }
        const time = item.age / item.life;
        item.a.lerpVectors(item.from,item.to,Math.max(0,time-.23));
        item.b.lerpVectors(item.from,item.to,time);
        dir.subVectors(item.b,item.a);
        item.mesh.position.copy(item.a).lerp(item.b,.5);
        item.mesh.scale.y = Math.max(.01,dir.length());
        item.mesh.quaternion.setFromUnitVectors(up,dir.normalize());
        item.tip.position.copy(item.b);
        item.flash.position.copy(item.b);
        item.flash.material.opacity = .86 * (1 - time * .45);
      }
    },
  };
}

function faceCamera(item, camera, height, size = 1) {
  const distance = item.position.distanceTo(camera.position);
  const worldPerPixel = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) * .5) * 2 / height;
  item.quaternion.copy(camera.quaternion);
  item.scale.setScalar(worldPerPixel * size);
}

export function createWorld(canvas, plane) {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  scene.fog = new THREE.FogExp2(0x90b9c6,.00152 / MAP_SCALE);
  const camera = new THREE.PerspectiveCamera(57,1,.75,1720 * MAP_SCALE);
  const battleCamera = new THREE.PerspectiveCamera(45,1,1.2,1720 * MAP_SCALE);
  const flightLayer = 1;
  camera.layers.enable(flightLayer);
  const amb = new THREE.HemisphereLight(0xcbe6ff,0x887965,1.68);
  const sun = new THREE.DirectionalLight(0xffedd1,3.068);
  sun.position.set(-288,490,205);
  const rim = new THREE.DirectionalLight(0x81c5ff,.74);
  rim.position.set(157,115,-240);
  scene.add(amb,sun,rim);
  // The shadow atlas only contains fixed landmarks and vegetation.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-288,right:288,bottom:-256,top:256,near:20,far:1080});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.19;
  sun.shadow.bias=-.00021;
  const { sky, oceanUniforms } = backdrop(scene);
  addTerrain(scene);
  landscape(scene);
  addCarrier(scene);
  const { flag, banner, red, blue } = addLookout(scene);
  clouds(scene);
  const glowTexture = radialTexture();
  const planePivot = new THREE.Group();
  const aircraft = new THREE.Group();
  aircraft.add(plane);
  planePivot.add(aircraft);
  scene.add(planePivot);
  const gear = plane.getObjectByName('Gear');
  const exhaust = new THREE.Group();
  aircraft.add(exhaust);
  const glow = new THREE.SpriteMaterial({ map: glowTexture, color: 0xffbe6f, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending });
  const jetMaterial = new THREE.MeshBasicMaterial({ color: 0xfca05a, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending });
  const jetGeometry = new THREE.ConeGeometry(.25,1.7,7);
  const flames = [];
  for (const x of [-.492,.492]) {
    const light = new THREE.Sprite(glow);
    light.position.set(x,2.38,9.01);
    light.scale.set(1.3,1.3,1);
    exhaust.add(light);
    const flame = new THREE.Mesh(jetGeometry,jetMaterial);
    flame.rotation.x = Math.PI / 2;
    exhaust.add(flame);
    flame.position.x = x;
    flame.position.y = 2.37;
    flames.push(flame);
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(13,20), new THREE.MeshBasicMaterial({
    color: 0x17242b, map: glowTexture, transparent: true, depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  const outline = impactOutline(scene,.80,1.26,0x192329,.83,9);
  const aim = impactOutline(scene,.31,1.29,0xffe08a,1,10);
  const cross = aimCross(0xffdf8a);
  const aimPoint = cross.group;
  scene.add(aimPoint);
  const home = ring(scene,.26);
  home.material.color.setHex(0x90ffff);
  const homeInner = ring(scene,.45);
  homeInner.material.color.setHex(0x90ffff);
  for (const item of [planePivot,shadow,outline.mesh,aim.mesh,aimPoint,home,homeInner]) {
    item.traverse(child => child.layers.set(flightLayer));
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.3,1,30,7,1,true),
    new THREE.MeshBasicMaterial({ color: 0x88e6fa, transparent: true, opacity: .12, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.position.set(SUMMIT.x,ground(SUMMIT.x,SUMMIT.z)+24,SUMMIT.z);
  scene.add(beam);
  const bombTemplate = ordnance(), shellTemplate = ordnance(true);
  const down = V(0,-1,0);
  const bombWake = new THREE.CylinderGeometry(.38,.06,1,7);
  const wakePaint = new THREE.MeshBasicMaterial({ color: 0xffefbe, transparent: true,
    opacity: .85, depthWrite: false, fog: false, toneMapped: false });
  const bombDirection = V(0,0,0);
  const makeBomb = () => {
    const root = new THREE.Group(), body = new THREE.Group();
    const casing = bombTemplate.clone();
    casing.traverse(child => child.layers.set(flightLayer));
    body.add(casing);
    const trail = new THREE.Mesh(bombWake,wakePaint);
    const lock = impactOutline(root,.55,1.3,0xff903c,.96,7);
    const cross = aimCross(0xff903c);
    root.add(body,trail,cross.group);
    root.traverse(child => child.layers.set(flightLayer));
    scene.add(root);
    return { root,body,trail,lock,cross };
  };
  const removeBomb = ({ root,lock,cross }) => {
    scene.remove(root);
    lock.mesh.geometry.dispose();
    lock.mesh.material.dispose();
    for (const part of cross.group.children) part.geometry.dispose();
    cross.dark.dispose();
    cross.light.dispose();
  };
  const shellGlow = new THREE.SpriteMaterial({ map: glowTexture, color: 0xff5632, transparent: true,
    opacity: .95, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const tailGeometry = new THREE.CylinderGeometry(.37,.025,1,5);
  const tailMaterial = new THREE.MeshBasicMaterial({ color: 0xff7451, transparent: true, opacity: .88,
    depthWrite: false, fog: false, toneMapped: false });
  const effects = createEffects(scene,glowTexture);
  const modelEnemies = new Map();
  const modelFriends = new Map();
  const friendlyPaint = unitMaterials(true), enemyPaint = unitMaterials(false);
  const inFlightBombs = new Map();
  const inFlightShells = new Map();
  const liveShells = new Set();
  const shellVector = V(0,0,0);
  const axisUp = V(0,1,0);
  const aimProjection = V(0,0,0);
  const rimProjection = V(0,0,0);
  const noseProjection = V(0,0,0);
  const eye = V(0,0,0);
  const look = V(0,0,0);
  const nextLook = V(0,0,0);
  let chaseYaw = 0;
  let chasePitch = 0;
  let battle = null, battleView = null;
  let viewportWidth, viewportHeight, currentMode;

  const contacts=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map:glowTexture,transparent:true,opacity:.815,color:0x101926,depthWrite:false}),96);
  contacts.frustumCulled=false;
  scene.add(contacts);
  const shadowPose=new THREE.Object3D();
  const clearModels = (models) => {
    for (const model of models.values()) scene.remove(model);
    models.clear();
  };
  const clearUnits = (models) => {
    for (const model of models.values()) {
      scene.remove(model.group);
      model.dot.material.dispose();
      if (model.warning) {
        const { line, lock, pointer, geometry } = model.warning;
        scene.remove(line,lock,pointer);
        geometry.dispose();
        pointer.geometry.dispose();
        pointer.material.dispose();
        for (const beam of line.children) beam.material.dispose();
        for (const segment of [lock.children[0],lock.children[4]]) {
          segment.geometry.dispose();
          segment.material.dispose();
        }
      }
    }
    models.clear();
  };
  const syncUnits = (units, models, palette, animation, activeFlight) => {
    for (const unit of units) {
      let model = models.get(unit.id);
      if (!model) {
        model = makeUnit(palette,unit,glowTexture);
        scene.add(model.group);
        models.set(unit.id,model);
      }
      model.group.visible = unit.alive;
      const charging = activeFlight && unit.alive && unit.antiAir && unit.lock && unit.airCharge > 0;
      if (charging && !model.warning) model.warning = makeWarning(scene);
      if (model.warning) model.warning.line.visible = model.warning.lock.visible = model.warning.pointer.visible = !!charging;
      if (unit.alive) {
        const movement = Math.hypot(unit.x - model.group.position.x,unit.z - model.group.position.z);
        model.group.position.set(unit.x,ground(unit.x,unit.z)+.17,unit.z);
        const dx=(ground(unit.x+1,unit.z)-ground(unit.x-1,unit.z))*.5;
        const dz=(ground(unit.x,unit.z+1)-ground(unit.x,unit.z-1))*.5;
        shadowPose.position.copy(model.group.position);
        shadowPose.position.y+=.19;
        shadowPose.rotation.set(-Math.atan(dz),-unit.yaw,Math.atan(dx),'ZXY');
        const tank=unit.kind==='tank';
        shadowPose.scale.set(tank?10:4.49,1,tank?13:4.49);
        shadowPose.updateMatrix();
        contacts.setMatrixAt(contacts.count++,shadowPose.matrix);
        if(tank) model.group.quaternion.copy(shadowPose.quaternion);
        else model.group.rotation.y=-unit.yaw;
        model.marker.visible=model.dot.visible=currentMode!=='title' && currentMode!=='result';
        if (model.leftLeg) {
          const stride = Math.sin(animation * 13 + unit.id) * (movement > .009 ? .51 : .07);
          model.body.position.y=Math.abs(stride)*.21;
          model.body.rotation.z=stride*.077;
          model.leftLeg.rotation.x = stride;
          model.rightLeg.rotation.x = -stride;
        }
        if (charging) {
          const charge = clamp(1 - unit.airCharge / 1.5,0,1);
          const pulse = .5 + .5 * Math.sin(animation * (14 + charge * 11));
          const dx = unit.lock.x - unit.x, dz = unit.lock.z - unit.z;
          model.turret.rotation.y = -Math.atan2(dx,-dz) + unit.yaw;
          model.gun.rotation.x = clamp(Math.atan2(unit.lock.y - model.group.position.y,Math.hypot(dx,dz)),0,1.25);
          model.dot.material.color.setHex(0xff2811);
          model.dot.material.opacity = .52 + pulse * .42;
          model.dot.scale.setScalar(5.2 + pulse * 5.4);
          paintWarning(model.warning,unit,camera,viewportWidth,viewportHeight,animation,charge);
        } else {
          if (model.turret) {
            model.turret.rotation.y = 0;
            model.gun.rotation.x = 0;
          }
          model.dot.material.color.setHex(palette.accent);
          model.dot.material.opacity = .45;
          model.dot.scale.set(5,5,1);
        }
      }
    }
  };

  function syncShells(shells) {
    liveShells.clear();
    for (const shell of shells) {
      liveShells.add(shell.id);
      let model = inFlightShells.get(shell.id);
      if (!model) {
        model = new THREE.Group();
        const head = shellTemplate.clone();
        const glow = new THREE.Sprite(shellGlow);
        glow.scale.set(7.1,7.1,1);
        model.add(head,glow,new THREE.Mesh(tailGeometry,tailMaterial));
        scene.add(model);
        inFlightShells.set(shell.id,model);
      }
      model.position.set(shell.x,shell.y,shell.z);
      shellVector.set(shell.toX - shell.fromX,shell.toY - shell.fromY,shell.toZ - shell.fromZ);
      const distance = shellVector.length();
      const length = clamp(distance * shell.age / shell.flight,.2,19);
      const tail = model.children[2];
      tail.scale.y = length;
      if (distance > 0) {
        shellVector.divideScalar(distance);
        tail.quaternion.setFromUnitVectors(axisUp,shellVector);
        model.children[0].quaternion.copy(tail.quaternion);
        tail.position.copy(shellVector).multiplyScalar(-length * .5);
      }
    }
    for (const [id,model] of inFlightShells) {
      if (!liveShells.has(id)) {
        scene.remove(model);
        inFlightShells.delete(id);
      }
    }
  }

  function resize() {
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;
    renderer.setSize(viewportWidth,viewportHeight,false);
    camera.aspect = viewportWidth / viewportHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize',resize);
  resize();

  function openBattle(game,hit) {
    let closest;
    let distance = Infinity;
    for (const ally of game.allies) {
      const range = Math.hypot(hit.x - ally.x,hit.z - ally.z);
      if (ally.alive && range < distance) {
        closest = ally;
        distance = range;
      }
    }
    const length = closest ? Math.min(distance,105) : 0;
    const dx = distance > 1 && closest ? (hit.x - closest.x) / distance : .8;
    const dz = distance > 1 && closest ? (hit.z - closest.z) / distance : -.6;
    const x = hit.x - dx * length * .46;
    const z = hit.z - dz * length * .46;
    const y = ground(x,z);
    const span = Math.max(55,length * .63 + 39);
    battleCamera.position.set(x - dz * span * .91 - dx * span * .22,
      y + span * .67,z + dx * span * .91 - dz * span * .22);
    battleCamera.position.y = Math.max(battleCamera.position.y,ground(battleCamera.position.x,battleCamera.position.z) + 18);
    battleCamera.lookAt(x,y + 2.4,z);
    return { started: hit.at, until: hit.at + 3.5, count: hit.count };
  }

  function renderBattle(game) {
    const hit = effects.takeHit();
    const now = game.player.launch;
    battleView = null;
    if (game.mode !== 'flight') {
      battle = null;
      return;
    }
    if (hit && now - hit.at < 3.5) {
      if (!battle || hit.at > battle.until) {
        battle = openBattle(game,hit);
      } else {
        battle.count += hit.count;
        battle.until = Math.min(battle.started + 5.3,hit.at + 3.5);
      }
    }
    if (!battle || now >= battle.until || viewportWidth < 720 || viewportHeight < 540) return;
    const width = Math.round(clamp(viewportWidth * .24,225,346));
    const height = Math.round(width * .57);
    const x = 30;
    const bottom = 154;
    battleView = { x, y: viewportHeight - height - bottom, width, height, count: battle.count, advancing: game.lastFront > 0 };
    battleCamera.aspect = width / height;
    battleCamera.updateProjectionMatrix();
    sky.position.copy(battleCamera.position);
    renderer.setViewport(x,bottom,width,height);
    renderer.setScissor(x,bottom,width,height);
    renderer.setScissorTest(true);
    effects.projectMarks(battleCamera,height);
    renderer.render(scene,battleCamera);
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,viewportWidth,viewportHeight);
    sky.position.copy(camera.position);
  }

  function cameraMode(game, target, dt, animation, cut) {
    const player = game.player;
    const portrait=camera.aspect<=.96;
    if(camera.view?.enabled)camera.clearViewOffset();
    if (game.mode === 'title') {
      const glide = Math.sin(animation*.22), lift=Math.sin(animation*.73)*.31;
      planePivot.position.set(78+glide*2,113+lift,343);
      planePivot.rotation.y = 2.205 + glide*.068;
      aircraft.rotation.set(.048,0,.269+glide*.046);
      const distance=portrait ? 26*.92/camera.aspect : 20.8;
      eye.set(78+glide*2,115+distance*.315,343+distance);
      nextLook.set(78+glide*2,115.45,343);
      camera.fov=portrait ? 46 : THREE.MathUtils.radToDeg(2*Math.atan(.869/camera.aspect));
      camera.setViewOffset(viewportWidth,viewportHeight,portrait?0:-viewportWidth*.183,
        portrait?viewportHeight*.193:viewportHeight*.008,viewportWidth,viewportHeight);
    } else if(game.mode==='result') {
      const angle=animation*.064;
      const radius=portrait ? 27 : game.result.victory?22:21;
      const tank=game.enemies.find(u=>u.alive&&u.kind==='tank'&&!u.antiAir)||game.enemies.find(u=>u.alive&&u.kind==='tank');
      const anchor=game.result.victory ? SUMMIT : tank||SUMMIT;
      const y=ground(anchor.x,anchor.z);
      eye.set(anchor.x+radius*Math.sin(.18*Math.sin(angle)+(game.result.victory?.9:.23)),y+(game.result.victory?12:9),anchor.z+radius*.76);
      nextLook.set(anchor.x,y+(game.result.victory?7.1:2.61),anchor.z);
      camera.fov=42;
      camera.setViewOffset(viewportWidth,viewportHeight,portrait?0:-viewportWidth*.174,
        portrait?viewportHeight*.213:0,viewportWidth,viewportHeight);
    } else if (game.mode === 'observe') {
      const center = route(clamp(game.front + .084,.16,1.01));
      const angle = 2.68 + animation*.115;
      eye.set(center.x+Math.sin(angle)*126,ground(center.x,center.z)+72,center.z+Math.cos(angle)*122);
      nextLook.set(center.x,ground(center.x,center.z)+4,center.z);
      camera.fov = 54;
    } else {
      const follow = cut ? 1 : 1 - Math.exp(-4.2 * dt);
      const turn = player.yaw - chaseYaw;
      chaseYaw += Math.atan2(Math.sin(turn),Math.cos(turn)) * follow;
      const sine = Math.sin(chaseYaw), cosine = Math.cos(chaseYaw);
      const airborne = smooth(clamp((player.launch - .75) / 1.8,0,1));
      const compact = clamp((1.3 - camera.aspect) / .84,0,1);
      const high = smooth(clamp((player.y - 48) / 100,0,1));
      const behind = THREE.MathUtils.lerp(39,58 - high * 12,airborne);
      const shoulder = (50 - compact * 29) * airborne;
      const rise = THREE.MathUtils.lerp(16,62 + high * 23,airborne);
      eye.set(player.x - sine * behind + cosine * shoulder,player.y + rise,
        player.z + cosine * behind + sine * shoulder);
      eye.y = Math.max(eye.y,ground(eye.x,eye.z) + 9);

      // Keep a stable lens over hills. The lagging boom shows the jet banking into the turn.
      camera.fov = THREE.MathUtils.lerp(58,62 - 9 * high,airborne) + 16 * compact;
      const forward = Math.hypot(target.x - eye.x,target.z - eye.z);
      const bearing = Math.atan2(target.x - eye.x,eye.z - target.z);
      const offset = Math.atan2(Math.sin(bearing - chaseYaw),Math.cos(bearing - chaseYaw));
      const viewYaw = chaseYaw + (offset - .12 * (1 - compact)) * airborne;
      const pitch = Math.atan2(target.y - eye.y,forward) - .035;
      chasePitch = THREE.MathUtils.lerp(chasePitch,THREE.MathUtils.lerp(-.24,pitch,airborne),follow);
      look.set(eye.x + Math.sin(viewYaw) * 100,eye.y + Math.tan(chasePitch) * 100,eye.z - Math.cos(viewYaw) * 100);
      const trauma = effects.shake();
      camera.position.copy(eye);
      camera.position.x += Math.sin(animation * 106) * trauma * .24;
      camera.position.y += Math.cos(animation * 117) * trauma * .28;
    }
    if (game.mode !== 'flight') {
      const blend = cut ? 1 : 1 - Math.exp(-3.2 * dt);
      camera.position.lerp(eye,blend);
      look.lerp(nextLook,blend);
    }
    camera.lookAt(look);
    if (game.mode === 'flight') camera.rotateZ(player.bank * .095);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (game.mode === 'flight' && player.launch >= 2.7) {
      aircraft.updateWorldMatrix(true,false);
      noseProjection.set(0,2.2,-9.55).applyMatrix4(aircraft.matrixWorld).project(camera);
      const topMargin = viewportWidth <= 550 ? 154 : viewportHeight <= 580 ? 102 : 97;
      const safeTop = 1 - 2 * topMargin / viewportHeight;
      const correction = clamp(noseProjection.y - safeTop,0,.45);
      camera.projectionMatrix.elements[9] += correction;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    sky.position.copy(camera.position);
  }

  const showExhibit = exhibit(renderer,plane,()=>window.dispatchEvent(new Event('resize')));
  function render(game, dt, animation, cut = false) {
    const player = game.player;
    if(game.mode==='title'&&showExhibit(dt))return null;
    const target = game.mode === 'flight' ? bombTarget(player) : null;
    if (target) target.y = ground(target.x,target.z) + 1.35;
    if(currentMode!=='result'&&game.mode==='result')effects.clear();
    if (game.mode !== 'title') {
      const runway = 1 - smooth(clamp((player.launch - 1) / .45,0,1));
      planePivot.position.set(player.x,player.y - runway * 1.35,player.z);
      planePivot.rotation.y = -player.yaw;
      aircraft.rotation.set(player.pitch,0,player.bank,'YXZ');
    }
    const compact = game.mode === 'flight' ? clamp((1.3 - camera.aspect) / .84,0,1) : 0;
    const airborne = smooth(clamp((player.launch - .75) / 1.8,0,1));
    aircraft.scale.setScalar(1 + airborne * (.46 - compact * .37));
    cameraMode(game,target,dt,animation,cut || currentMode !== game.mode);
    currentMode = game.mode;
    planePivot.visible = !player.dead && game.mode !== 'result';
    const thrust = game.mode === 'title' ? .67 : clamp(.23 + player.speed / 78 + Math.max(0,player.vertical) / 105,.23,1);
    glow.opacity = thrust * (.58 + Math.sin(animation * 46) * .10);
    jetMaterial.opacity = thrust * .78;
    exhaust.visible = player.launch > .15 || game.mode === 'title';
    flames.forEach((flame,index) => {
      const length = .38 + thrust * (.70 + Math.sin(animation * 36 + index) * .18);
      flame.scale.y = length;
      flame.position.z = 8.94 + length * .78;
    });
    if (gear) {
      const retract = smooth(clamp((player.launch - 1.26) / .77,0,1));
      gear.visible = game.mode === 'flight' && retract < 1;
      gear.position.y = retract * 1.55;
      gear.scale.y = 1 - retract * .48;
    }
    shadow.visible = game.mode === 'flight' && player.launch < 2.1;
    if (shadow.visible) {
      shadow.position.set(player.x,deck + .025,player.z);
      shadow.material.opacity = .47 * (1 - smooth(clamp((player.launch - 1.15) / .95,0,1)));
    }
    oceanUniforms.clock.value = animation;

    contacts.count=0;
    syncUnits(game.enemies,modelEnemies,enemyPaint,animation,game.mode === 'flight');
    syncUnits(game.allies,modelFriends,friendlyPaint,animation,false);
    contacts.instanceMatrix.needsUpdate=true;
    syncShells(game.mode==='result'?[]:game.shells);
    const summitCaptured = game.result?.victory === true;
    banner.material = summitCaptured ? blue : red;
    const cloth=banner.geometry.attributes.position;
    for(let i=0;i<cloth.count;i++){
      const x=cloth.getX(i);
      cloth.setZ(i,x*.105*Math.sin(x*1.51+cloth.getY(i)*.26-animation*3.71));
    }
    cloth.needsUpdate=true;
    banner.rotation.y = .55+Math.sin(animation*1.35)*.1;
    beam.visible=game.mode === 'flight' || game.mode === 'observe';
    beam.material.color.setHex(summitCaptured ? 0x60f0ff : 0xffbc70);
    flag.rotation.y = Math.sin(animation*1.6)*.11;

    aim.mesh.visible = outline.mesh.visible = aimPoint.visible = !!target && player.launch >= 2.7;
    home.visible = homeInner.visible = game.mode === 'flight' && player.departed && needsResupply(player);
    if (home.visible) {
      placeRing(home,HOME.x,HOME.z,HOME.radius);
      placeRing(homeInner,HOME.x,HOME.z,HOME.radius - 1.7);
    }
    let aimInfo = null;
    if (aim.mesh.visible) {
      const color = player.ammo <= 0 ? 0xb8c6c7 : 0xffe18b;
      aim.mesh.material.color.setHex(color);
      cross.light.color.setHex(color);
      const weight = camera.position.distanceTo(target) * Math.tan(camera.fov * Math.PI / 360) * 12 / viewportHeight;
      outline.place(target.x,target.z,target.radius,weight);
      aim.place(target.x,target.z,target.radius,weight);
      aimPoint.position.set(target.x,target.y,target.z);
      faceCamera(aimPoint,camera,viewportHeight);
      aimProjection.copy(aimPoint.position).project(camera);
      if (Math.abs(aimProjection.x) < .94 && Math.abs(aimProjection.y) < .90 && aimProjection.z < 1) {
        rimProjection.setFromMatrixColumn(camera.matrixWorld,0).multiplyScalar(target.radius).add(aimPoint.position).project(camera);
        aimInfo = { x: (aimProjection.x + 1) * viewportWidth * .5,
          y: (1 - aimProjection.y) * viewportHeight * .5, water: target.y < 2.1, radius: target.radius,
          radiusPixels: Math.abs(rimProjection.x - aimProjection.x) * viewportWidth * .5 };
      }
    }

    const keep = new Set();
    for (const bomb of game.mode==='result'?[]:game.bombs) {
      keep.add(bomb.id);
      let model = inFlightBombs.get(bomb.id);
      if (!model) {
        model = makeBomb();
        inFlightBombs.set(bomb.id,model);
      }
      // The release solution is immutable, even while the next sight follows the turn.
      const { body,trail,lock,cross } = model;
      const t = clamp(bomb.age / bomb.fall,0,1);
      const dx = bomb.x - bomb.startX, dz = bomb.z - bomb.startZ;
      const dy = bomb.height - bomb.startY;
      body.position.set(bomb.startX + dx*t,bomb.startY + dy*t*t,bomb.startZ + dz*t);
      body.quaternion.setFromUnitVectors(axisUp,bombDirection.set(dx,2*dy*t,dz).normalize());
      body.scale.setScalar(clamp(body.position.distanceTo(camera.position) / 98,1,2.1));
      const elapsed = Math.min(t,.16 / bomb.fall);
      bombDirection.set(dx*elapsed,dy*elapsed*(2*t - elapsed),dz*elapsed);
      trail.position.copy(body.position).addScaledVector(bombDirection,-.5);
      trail.scale.y = bombDirection.length();
      trail.quaternion.setFromUnitVectors(axisUp,bombDirection.normalize());
      cross.group.position.set(bomb.x,bomb.height + 1.35,bomb.z);
      faceCamera(cross.group,camera,viewportHeight,.78);
      lock.place(bomb.x,bomb.z,bomb.radius,cross.group.scale.x * 4);
    }
    for (const [id,model] of inFlightBombs) {
      if (!keep.has(id)) {
        removeBomb(model);
        inFlightBombs.delete(id);
      }
    }
    effects.update(dt);
    effects.projectMarks(camera,viewportHeight);
    renderer.render(scene,camera);
    renderBattle(game);
    return aimInfo;
  }
  return {
    render,
    effects,
    get battleView() { return battleView; },
    reset() {
      currentMode = undefined;
      battle = battleView = null;
      effects.clear();
      clearUnits(modelEnemies);
      clearUnits(modelFriends);
      for (const model of inFlightBombs.values()) removeBomb(model);
      inFlightBombs.clear();
      clearModels(inFlightShells);
    },
  };
}
