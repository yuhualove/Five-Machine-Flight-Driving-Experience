import { Frustum, Matrix4, Box3, Vector3 } from 'three';

// 以小片林地为单位做视锥剔除，同一材质仍只提交一次。
// 小窗与主镜头分别填充。两次 renderer.render 分别上传当前可见实例。
export function scenery(meshes) {
  const frustum = new Frustum(),
    matrix = new Matrix4(),
    p = new Vector3();
  const groups = meshes.map((mesh) => {
    const cells = new Map();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      p.setFromMatrixPosition(matrix);
      const key = Math.floor(p.x / 72) + ',' + Math.floor(p.z / 72);
      if (!cells.has(key)) cells.set(key, { bounds: new Box3(), transforms: [], colors: [] });
      const cell = cells.get(key);
      cell.bounds.expandByPoint(p);
      cell.transforms.push(...matrix.elements);
      if (mesh.instanceColor) cell.colors.push(...mesh.instanceColor.array.subarray(i * 3, i * 3 + 3));
    }
    for (const cell of cells.values()) {
      cell.bounds.expandByScalar(9);
      cell.transforms = new Float32Array(cell.transforms);
      cell.colors = new Float32Array(cell.colors);
    }
    mesh.frustumCulled = false;
    return { mesh, cells: [...cells.values()] };
  });
  return (camera) => {
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const { mesh, cells } of groups) {
      let n = 0;
      for (const cell of cells) {
        if (!frustum.intersectsBox(cell.bounds)) continue;
        mesh.instanceMatrix.array.set(cell.transforms, n * 16);
        if (mesh.instanceColor) mesh.instanceColor.array.set(cell.colors, n * 3);
        n += cell.transforms.length / 16;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
}
