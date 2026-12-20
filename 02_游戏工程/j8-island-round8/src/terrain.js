import * as T from 'three';
import { MAP_SCALE, terrainHeight, ground, route, seeded, clamp } from './sim.js';

function fieldTexture() {
  const data = new Uint8Array(256 * 256),
    random = seeded(88);
  for (let i = 0; i < data.length; i++) data[i] = random() * 255;
  const texture = new T.DataTexture(data, 256, 256, T.RedFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function surfaceMaterial(texture, road) {
  const material = new T.MeshStandardMaterial(
    road ? { color: 0x927d63, roughness: 0.91, side: T.DoubleSide } : { vertexColors: true, roughness: 1 },
  );
  material.customProgramCacheKey = () => (road ? 'track' : 'land');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dust = { value: texture };
    shader.vertexShader =
      'varying vec2 soil;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsoil=' + (road ? 'uv;' : 'position.xz;'),
      );
    const detail = road
      ? `
      float edge=abs(soil.x-.5);
      float dirt=texture2D(dust,soil*.12).r;
      float track=1.-smoothstep(.026,.1,abs(edge-.235));
      diffuseColor.rgb*=.82+.4*dirt-.25*track-.33*smoothstep(.37,.5,edge);`
      : `
      float field=.43*texture2D(dust,soil*.00043).r+.28*texture2D(dust,soil*.0016).r
                 +.18*texture2D(dust,soil*.0054).r+.11*texture2D(dust,soil*.014).r;
      diffuseColor.rgb*=.22+1.22*field;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.27,.184),smoothstep(.56,.78,field)*.55);`;
    shader.fragmentShader =
      'varying vec2 soil; uniform sampler2D dust;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + detail);
  };
  return material;
}

export function slope(x, z) {
  return new T.Vector3(
    terrainHeight(x - 3, z) - terrainHeight(x + 3, z),
    6,
    terrainHeight(x, z - 3) - terrainHeight(x, z + 3),
  ).normalize();
}

export function addTerrain(scene) {
  const texture = fieldTexture();
  const points = [],
    positions = [],
    normals = [],
    colors = [],
    indices = [];
  const green = new T.Color(0x465744),
    dry = new T.Color(0x949062);
  const rock = new T.Color(0x777670),
    sand = new T.Color(0xc5af88);
  const width = 123;
  for (let j = -57; j <= 23; j++)
    for (let i = -62; i <= 60; i++) {
      const x = (i * 8 + (j % 2) * 4 + 1.6 * Math.sin(i * 11 + j * 7.3)) * MAP_SCALE;
      const z = (j * 8 + 1.35 * Math.sin(i * 13.3 - j * 9)) * MAP_SCALE;
      const h = terrainHeight(x, z);
      points.push(new T.Vector3(x, h, z));
      positions.push(x, h, z);
      const n = slope(x, z);
      normals.push(n.x, n.y, n.z);
      const mix =
        0.5 + 0.24 * Math.sin(x * 0.057 + Math.sin(z * 0.074) * 2) + 0.26 * Math.cos(z * 0.086 - 0.026 * x);
      const c = green
        .clone()
        .lerp(dry, mix)
        .lerp(rock, clamp((1 - n.y) * 3, 0, 0.82))
        .lerp(sand, 1 - T.MathUtils.smoothstep(h, 0.5, 5));
      colors.push(c.r, c.g, c.b);
    }
  const cell = (i, j) => {
    const a = (j + 57) * width + i + 62,
      b = a + 1,
      c = a + width,
      d = c + 1;
    return j % 2 ? [a, c, b, b, c, d] : [a, c, d, a, d, b];
  };
  for (let j = -57; j < 23; j++)
    for (let i = -62; i < 60; i++) {
      const f = cell(i, j);
      for (let k = 0; k < 6; k += 3) {
        const a = f[k],
          b = f[k + 1],
          c = f[k + 2];
        if (Math.max(points[a].y, points[b].y, points[c].y) >= -2.8) indices.push(a, b, c);
      }
    }
  const land = new T.BufferGeometry();
  land.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  land.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  land.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  land.setIndex(indices);
  scene.add(new T.Mesh(land, surfaceMaterial(texture, false)));

  // 只测脚下相邻九格，贴合渲染网格，防止坡面截断路肩。
  const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0)),
    hit = new T.Vector3();
  function surface(x, z) {
    const u = Math.floor(x / (8 * MAP_SCALE)),
      v = Math.floor(z / (8 * MAP_SCALE));
    ray.origin.set(x, 200, z);
    for (let i = u - 1; i <= u + 1; i++)
      for (let j = v - 1; j <= v + 1; j++) {
        const f = cell(i, j);
        for (let k = 0; k < 6; k += 3)
          if (ray.intersectTriangle(points[f[k]], points[f[k + 1]], points[f[k + 2]], false, hit))
            return hit.y;
      }
    return ground(x, z);
  }
  const road = new T.BufferGeometry(),
    path = [],
    uv = [],
    faces = [];
  for (let i = 0; i <= 285; i++) {
    const t = (i / 3 - 8) / 86;
    for (const side of [-1, 1]) {
      const { x, z } = route(t, -8 + 8 * Math.sin(t * 14) + side * (2.4 + Math.cos(t * 6) * 0.5));
      path.push(x, surface(x, z) + 0.57, z);
      uv.push((side + 1) / 2, i);
    }
    const a = i * 2;
    if (i < 285) faces.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  road.setAttribute('position', new T.Float32BufferAttribute(path, 3));
  road.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  road.setIndex(faces);
  road.computeVertexNormals();
  scene.add(new T.Mesh(road, surfaceMaterial(texture, true)));
}
