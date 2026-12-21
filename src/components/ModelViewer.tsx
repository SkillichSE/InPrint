"use client";
import { useEffect, useState } from "react";
import ModelCanvas, { type Stats } from "./ModelCanvas";

type Bed = { x: number; y: number; z: number } | null;

export default function ModelViewer({ fileId, format, bed }: { fileId: number; format: string; bed: Bed }) {
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null);
  const [size, setSize] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { url } = await (await fetch(`/api/file?id=${fileId}&json=1`)).json();
        const res = await fetch(url);
        if (!res.ok) throw new Error();
        setBuffer(await res.arrayBuffer());
      } catch { setError("Не удалось загрузить модель."); }
    })();
  }, [fileId]);

  const fits = size && bed
    ? size.z <= bed.z && ((size.x <= bed.x && size.y <= bed.y) || (size.x <= bed.y && size.y <= bed.x))
    : null;

  return (
    <div>
      {buffer && <ModelCanvas buffer={buffer} format={format} bed={bed} onStats={setSize} />}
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
