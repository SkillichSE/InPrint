"use client";
import { useEffect, useRef, useState } from "react";
import type * as T from "three";

export type Stats = { x: number; y: number; z: number; cm3: number };
type Props = {
  buffer: ArrayBuffer; format: string; color?: string; finish?: string;
  bed?: { x: number; y: number; z: number } | null; onStats?: (s: Stats) => void;
};

const LOOK: Record<string, Partial<T.MeshPhysicalMaterialParameters>> = {
  "Матовый": { roughness: 0.95 }, "Шёлк": { roughness: 0.25, metalness: 0.55 },
  "Прозрачный": { roughness: 0.1, transparent: true, opacity: 0.45 }, "С блёстками": { roughness: 0.3, metalness: 0.7 },
  "Карбон": { roughness: 0.8, metalness: 0.3 },
};

/** 3D-предпросмотр: модель «печатается» снизу вверх, потом медленно вращается. Работает и с локальным файлом. */
export default function ModelCanvas({ buffer, format, color = "#24b47e", finish = "Обычный", bed, onStats }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const paint = useRef<(c: string, f: string) => void>(() => {});
  const replay = useRef<() => void>(() => {});
  const look = useRef({ color, finish });
  const report = useRef(onStats);
  report.current = onStats;
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => { look.current = { color, finish }; paint.current(color, finish); }, [color, finish]);

  useEffect(() => {
    let dead = false;
    let dispose = () => {};
    setState("loading");
    (async () => {
      try {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        let model: T.Object3D;
        if (format === "stl") {
          const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
          model = new THREE.Mesh(new STLLoader().parse(buffer));
        } else {
          const { ThreeMFLoader } = await import("three/examples/jsm/loaders/3MFLoader.js");
          model = new ThreeMFLoader().parse(buffer);
        }
        if (dead || !box.current) return;
        model.updateMatrixWorld(true);

        // Объём замкнутой сетки: сумма знаковых объёмов тетраэдров
        let volume = 0;
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        const meshes: T.Mesh[] = [];
        model.traverse((o) => { if ((o as T.Mesh).isMesh) meshes.push(o as T.Mesh); });
        for (const m of meshes) {
          const pos = m.geometry.getAttribute("position");
          const index = m.geometry.index;
          const n = index ? index.count : pos.count;
          const at = (v: T.Vector3, i: number) => v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(m.matrixWorld);
          for (let i = 0; i < n; i += 3) volume += at(a, i).dot(at(b, i + 1).cross(at(c, i + 2))) / 6;
        }

        const bb = new THREE.Box3().setFromObject(model);
        const dim = bb.getSize(new THREE.Vector3());
        const center = bb.getCenter(new THREE.Vector3());
        model.position.sub(new THREE.Vector3(center.x, center.y, bb.min.z));
        report.current?.({ x: dim.x, y: dim.y, z: dim.z, cm3: Math.abs(volume) / 1000 });

        const el = box.current;
        const r = Math.max(dim.x, dim.y, dim.z) || 100;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, el.clientWidth / el.clientHeight, r / 100, r * 50);
        camera.up.set(0, 0, 1);
        camera.position.set(r * 1.5, -r * 1.5, r * 1.1);
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(el.clientWidth, el.clientHeight);
        renderer.localClippingEnabled = true;
        el.appendChild(renderer.domElement);

        scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(r, -r, 2 * r);
        scene.add(sun, model);

        const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
        const material = new THREE.MeshPhysicalMaterial({ clippingPlanes: [cut], side: THREE.DoubleSide, flatShading: true });
        meshes.forEach((m) => (m.material = material));
        paint.current = (hex, fin) => {
          material.setValues({ roughness: 0.55, metalness: 0, transparent: false, opacity: 1, ...LOOK[fin] });
          material.color.set(hex);
          material.emissive.set(fin === "Светящийся" ? hex : "#000000");
          material.emissiveIntensity = 0.45;
          material.needsUpdate = true;
        };
        paint.current(look.current.color, look.current.finish);

        const plate = Math.max(bed?.x ?? r * 1.6, bed?.y ?? r * 1.6);
        const grid = new THREE.GridHelper(plate, 12, 0x888888, 0x888888);
        grid.rotation.x = Math.PI / 2;
        (grid.material as T.Material).transparent = true;
        (grid.material as T.Material).opacity = 0.3;
        const layer = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.PlaneGeometry(dim.x * 1.1, dim.y * 1.1)),
          new THREE.LineBasicMaterial({ color: 0x24b47e }),
        );
        scene.add(grid, layer);
        if (bed) {
          const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(bed.x, bed.y, bed.z)), new THREE.LineBasicMaterial({ color: 0x24b47e }));
          frame.position.z = bed.z / 2;
          scene.add(frame);
        }

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.target.set(0, 0, dim.z / 2);
        controls.enableDamping = true;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        controls.autoRotate = !still;
        controls.autoRotateSpeed = 1.2;
        controls.addEventListener("start", () => (controls.autoRotate = false));

        let start = performance.now() - (still ? 10000 : 0);
        replay.current = () => (start = performance.now());
        let raf = 0;
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          const t = Math.min(1, Math.max(0, (now - start) / 2200));
          cut.constant = t < 1 ? dim.z * t : dim.z + 1;
          layer.position.z = dim.z * t;
          layer.visible = t < 1;
          controls.update();
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(loop);
        const resize = new ResizeObserver(() => {
          camera.aspect = el.clientWidth / el.clientHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(el.clientWidth, el.clientHeight);
        });
        resize.observe(el);
        setState("ready");
        dispose = () => {
          cancelAnimationFrame(raf); resize.disconnect(); controls.dispose();
          meshes.forEach((m) => m.geometry.dispose()); material.dispose();
          renderer.dispose(); renderer.domElement.remove();
        };
      } catch {
        if (!dead) setState("error");
      }
    })();
    return () => { dead = true; dispose(); };
  }, [buffer, format, bed?.x, bed?.y, bed?.z]);

  return (
    <div className="viewer-wrap">
      <div ref={box} className="viewer" />
      {state === "loading" && <p className="viewer-note">Читаю модель…</p>}
      {state === "error" && <p className="viewer-note error">Не удалось показать модель. Файл всё равно можно отправить.</p>}
      {state === "ready" && <button type="button" className="chip viewer-replay" onClick={() => replay.current()}>Повторить печать</button>}
    </div>
  );
}
