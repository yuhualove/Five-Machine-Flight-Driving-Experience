import * as T from 'three';

export function createTracers(scene, glow, colors) {
  const capacity = 256,
    active = [];
  const geometry = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(6 * capacity), 3).setUsage(T.DynamicDrawUsage);
  const rgb = new T.BufferAttribute(new Float32Array(6 * capacity), 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('color', rgb);
  const style = { transparent: true, blending: T.AdditiveBlending, depthWrite: false };
  const lines = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ ...style, vertexColors: true, opacity: 0.95 }),
  );
  const material = new T.MeshBasicMaterial({ ...style, map: glow });
  // 在视图空间展开光点，主摄像机和战果相机共用实例。
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      vec4 mvPosition=modelViewMatrix * instanceMatrix[3];
      mvPosition.xy+=position.xy*instanceMatrix[0][0];
      gl_Position=projectionMatrix*mvPosition;
    `,
    );
  };
  const lights = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, capacity);
  lights.frustumCulled = lines.frustumCulled = false;
  scene.add(lines, lights);
  const a = new T.Vector3(),
    b = a.clone(),
    matrix = new T.Matrix4(),
    tint = new T.Color();
  function add(e) {
    if (active.length >= capacity) active.shift();
    active.push({
      start: new T.Vector3(e.x, e.y, e.z),
      end: new T.Vector3(e.toX, e.toY, e.toZ),
      color: e.antiAir ? colors.light : colors[e.side],
      air: e.antiAir,
      life: e.life,
      age: 0,
    });
  }
  function update(dt) {
    let n = 0;
    for (const shot of active) {
      shot.age += dt;
      if (shot.age > shot.life) continue;
      active[n] = shot;
      const t = shot.age / shot.life;
      a.lerpVectors(shot.start, shot.end, Math.max(0, t - (shot.air ? 0.46 : 0.23)));
      b.lerpVectors(shot.start, shot.end, t);
      a.toArray(pos.array, n * 6);
      b.toArray(pos.array, n * 6 + 3);
      shot.color.toArray(rgb.array, n * 6);
      shot.color.toArray(rgb.array, n * 6 + 3);
      const size = shot.air ? 5.6 : 3.7;
      lights.setMatrixAt(n, matrix.makeScale(size, size, 1).setPosition(b));
      lights.setColorAt(n, tint.copy(shot.color).multiplyScalar(0.77 * (1 - t * 0.45)));
      n++;
    }
    active.length = lights.count = n;
    lights.visible = lines.visible = n > 0;
    geometry.setDrawRange(0, n * 2);
    if (n) {
      pos.needsUpdate = rgb.needsUpdate = true;
      lights.instanceMatrix.needsUpdate = lights.instanceColor.needsUpdate = true;
    }
  }
  return {
    add,
    update,
    clear() {
      active.length = 0;
      update(0);
    },
  };
}
