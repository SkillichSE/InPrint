"use client";
import { useEffect, useRef, useState } from "react";

type Bed = { x: number; y: number; z: number } | null;
type Info = { x: number; y: number; z: number } | null;

/** Просмотр STL/3MF на three.js: вращение, масштаб, габариты и проверка размера по столу принтера. */
export default function ModelViewer({ fileId, format, bed }: { fileId: number; format: string; bed: Bed }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Info>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let dispose = () => {};
    (async () => {
      try {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        const res = await fetch(`/api/file?id=${fileId}&json=1`);
        const { url } = await res.json();
        const buf = await (await fetch(url)).arrayBuffer();

        let object: import("three").Object3D;
        if (format === "stl") {
          const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
          object = new THREE.Mesh(new STLLoader().parse(buf), new THREE.MeshStandardMaterial({ color: 0x00ae42, roughness: 0.6 }));
        } else {
          const { ThreeMFLoader } = await import("three/examples/jsm/loaders/3MFLoader.js");
          object = new ThreeMFLoader().parse(buf);
        }
        // Модель кладём на стол по центру; ось Z печати направлена вверх
        const bb = new THREE.Box3().setFromObject(object);
        const dim = bb.getSize(new THREE.Vector3());
        setSize({ x: dim.x, y: dim.y, z: dim.z });
        const center = bb.getCenter(new THREE.Vector3());
        object.position.sub(new THREE.Vector3(center.x, center.y, bb.min.z));
        object.rotation.x = 0;

        const el = box.current!;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, el.clientWidth / el.clientHeight, 1, 5000);
        const r = Math.max(dim.x, dim.y, dim.z) || 100;
        camera.up.set(0, 0, 1);
        camera.position.set(r * 1.6, -r * 1.6, r * 1.2);
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(el.clientWidth, el.clientHeight);
        el.appendChild(renderer.domElement);

        scene.add(new THREE.AmbientLight(0xffffff, 0.8));
        const light = new THREE.DirectionalLight(0xffffff, 1.2);
        light.position.set(r, -r, 2 * r);
        scene.add(light);
        scene.add(object);
        const plate = bed ?? { x: r * 1.5, y: r * 1.5, z: r };
        const grid = new THREE.GridHelper(Math.max(plate.x, plate.y), 10, 0x888888, 0xcccccc);
        grid.rotation.x = Math.PI / 2;
        scene.add(grid);
        if (bed) {
          const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(bed.x, bed.y, bed.z)), new THREE.LineBasicMaterial({ color: 0x00ae42 }));
          frame.position.z = bed.z / 2;
          scene.add(frame);
        }

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.target.set(0, 0, dim.z / 2);
        controls.update();
        let raf = 0;
        const loop = () => { raf = requestAnimationFrame(loop); renderer.render(scene, camera); };
        loop();
        dispose = () => { cancelAnimationFrame(raf); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); };
      } catch {
        setError("Не удалось показать модель. Файл всё равно можно скачать.");
      }
    })();
    return () => dispose();
  }, [fileId, format, bed?.x, bed?.y, bed?.z]);

  // Допускаем поворот модели вокруг вертикальной оси
  const fits = size && bed
    ? size.z <= bed.z && ((size.x <= bed.x && size.y <= bed.y) || (size.x <= bed.y && size.y <= bed.x))
    : null;

  return (
    <div>
      <div ref={box} className="viewer" />
      {error && <p className="error">{error}</p>}
      {size && (
        <p className={fits === false ? "warn" : "muted"}>
          Размер {size.x.toFixed(0)}×{size.y.toFixed(0)}×{size.z.toFixed(0)} мм
          {bed && (fits ? `. Влезает на стол ${bed.x}×${bed.y}×${bed.z} мм.` : `. Не влезает на стол ${bed.x}×${bed.y}×${bed.z} мм: выберите принтер с большим столом.`)}
        </p>
      )}
    </div>
  );
}
