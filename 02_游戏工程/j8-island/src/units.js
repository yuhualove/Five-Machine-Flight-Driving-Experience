import * as T from 'three';
import { armor, soldier } from './models.js';
import { ground, clamp, distance } from './sim.js';

// 骨架只用于计算姿态，同类单位共用几何、材质和实例缓冲。
export function createUnits(scene, glow, makeWarning, paintWarning) {
  const batches = [],
    kits = new Map(),
    actors = new Map(),
    markers = [];
  const projection = new T.Vector3(),
    contact = new T.Object3D();
  const capacity = 128;
  function batch(geometry, material) {
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    batches.push(mesh);
    scene.add(mesh);
    return mesh;
  }
  const shadows = batch(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: glow,
      color: 0x151c18,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  function createActor(u, ally) {
    const infantry = u.kind === 'infantry',
      key = [ally, infantry, !!u.antiAir].join('/');
    if (!kits.has(key)) {
      const root = infantry ? soldier(ally) : armor(u.antiAir, ally),
        parts = [];
      root.traverse((m) => parts.push(batch(m.geometry, m.material)));
      kits.set(key, { root, parts });
    }
    const { root, parts } = kits.get(key),
      group = root.clone(),
      nodes = [];
    group.traverse((m) => nodes.push(m));
    return {
      group,
      parts,
      nodes,
      infantry,
      ally,
      unit: u,
      max: u.maxHp ?? (infantry ? (ally ? 54 : 48) : ally ? 124 : 108),
      hp: u.hp,
      until: 0,
      leg: group.getObjectByName('LeftLeg'),
      other: group.getObjectByName('RightLeg'),
      turret: group.getObjectByName('Turret'),
      gun: group.getObjectByName('Gun'),
    };
  }
  function update(game, camera, target, w, h, time) {
    markers.length = 0;
    for (const m of batches) m.count = 0;
    const focus = game.mode === 'flight' && game.player.launch >= 2.7;
    for (const list of [game.enemies, game.allies])
      for (const u of list) {
        if (!actors.has(u)) actors.set(u, createActor(u, list === game.allies));
        const a = actors.get(u),
          { group, infantry, ally } = a;
        const locking = !!(focus && u.alive && u.antiAir && u.lock && u.airCharge > 0);
        if (locking && !a.warning) a.warning = makeWarning(scene);
        if (a.warning) a.warning.line.visible = a.warning.lock.visible = a.warning.pointer.visible = locking;
        if (!u.alive || game.mode === 'title') continue;
        const movement = distance(u.x, u.z, group.position.x, group.position.z);
        group.position.set(u.x, ground(u.x, u.z) + 0.17, u.z);
        group.rotation.y = -u.yaw;
        if (infantry) {
          a.leg.rotation.x = Math.sin(time * 13 + u.id) * (movement > 0.009 ? 0.51 : 0.07);
          a.other.rotation.x = -a.leg.rotation.x;
        } else if (locking) {
          const dx = u.lock.x - u.x,
            dz = u.lock.z - u.z;
          a.turret.rotation.y = -Math.atan2(dx, -dz) + u.yaw;
          a.gun.rotation.x = clamp(Math.atan2(u.lock.y - group.position.y, Math.hypot(dx, dz)), 0, 1.25);
          paintWarning(a.warning, u, camera, w, h, time, clamp(1 - u.airCharge / 1.5, 0, 1));
        } else {
          a.turret.rotation.y = a.gun.rotation.x = 0;
        }
        projection.copy(group.position);
        projection.y += 3.63;
        projection.project(camera);
        const inFrame =
          projection.z > 0 &&
          projection.z < 1 &&
          Math.abs(projection.x) < 1.12 &&
          Math.abs(projection.y) < 1.18;
        // 保留离屏单位给命中近景相机。
        if (inFrame || (game.mode === 'flight' && game.removed > 0)) {
          group.updateMatrixWorld();
          for (let i = 0; i < a.parts.length; i++) {
            const mesh = a.parts[i];
            mesh.setMatrixAt(mesh.count++, a.nodes[i].matrixWorld);
          }
          contact.position.copy(group.position);
          contact.position.y += 0.13;
          contact.scale.set(infantry ? 4.2 : 9, infantry ? 5 : 11, 1);
          contact.updateMatrix();
          shadows.setMatrixAt(shadows.count++, contact.matrix);
        }
        if (u.hp < a.hp) a.until = game.time + 1.6;
        a.hp = u.hp;
        if (!inFrame || (!focus && game.mode !== 'observe')) continue;
        a.x = Math.round(w * (1 + projection.x) * 0.5);
        a.y = Math.round(h * (1 - projection.y) * 0.5) - Math.min(14, h * 0.017);
        a.time = game.time;
        a.locking = locking;
        a.dist = target ? distance(u.x, u.z, target.x, target.z) : Infinity;
        a.covered = !!target && !ally && a.dist <= target.radius;
        a.priority = locking ? 3 : a.covered ? 2 : a.until > game.time ? 1 : 0;
        markers.push(a);
      }
    for (const m of batches) {
      m.visible = m.count > 0;
      if (m.visible) {
        m.instanceMatrix.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0, m.count * 16);
        m.instanceMatrix.needsUpdate = true;
      }
    }
    markers.sort((a, b) => b.priority - a.priority || a.dist - b.dist || a.y - b.y);
  }
  function reset() {
    for (const { warning } of actors.values()) {
      if (!warning) continue;
      const geometries = new Set(),
        materials = new Set();
      for (const item of [warning.line, warning.pointer, warning.lock]) {
        scene.remove(item);
        item.traverse((o) => {
          if (o.geometry) geometries.add(o.geometry);
          if (o.material) materials.add(o.material);
        });
      }
      for (const resource of [...geometries, ...materials]) resource.dispose();
    }
    actors.clear();
    markers.length = 0;
  }
  return { update, markers, reset };
}
