import * as THREE from "three";

/** Объём всех мешей модели в мм³ (по знаковым тетраэдрам). */
export function meshVolume(model: THREE.Object3D): number {
  model.updateMatrixWorld(true);
  let volume = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute("position");
    const index = m.geometry.index;
    const n = index ? index.count : pos.count;
    const at = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(m.matrixWorld);
    for (let i = 0; i < n; i += 3) volume += at(a, i).dot(at(b, i + 1).cross(at(c, i + 2))) / 6;
  });
  return Math.abs(volume);
}
