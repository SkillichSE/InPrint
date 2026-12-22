"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const errors: Record<string, string> = {
  format: "Нужен файл STL или 3MF.", size: "Файл больше 30 МБ.", photo: "Не удалось подготовить фото.", meta: "Заполните название, лицензию и подтвердите, что печатали сами.",
  db: "Загрузка сейчас недоступна для этого заказа.", auth: "Войдите в аккаунт.",
};

async function compress(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej()), "image/webp", 0.8));
}

export default function Uploader({ kind, orderId, label, meta, disabled }: { kind: "printer_photo" | "result_photo" | "model" | "portfolio"; orderId?: number; label: string; meta?: Record<string, unknown>; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | string>("idle");
  const router = useRouter();

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setState("busy");
    try {
      const body: Blob = kind === "model" ? file : await compress(file);
      const type = kind === "model" ? file.type || "application/octet-stream" : "image/webp";
      const res = await fetch("/api/upload", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, meta, orderId, name: file.name, size: body.size, type }),
      });
      const json = await res.json();
      if (!res.ok) return setState(errors[json.error] ?? "Ошибка загрузки.");
      const put = await fetch(json.url, { method: "PUT", body, headers: { "content-type": type === "application/octet-stream" ? "application/octet-stream" : type } });
      if (!put.ok) return setState("Файл не загрузился. Попробуйте ещё раз.");
      const saved = await fetch("/api/upload", {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, meta, orderId, name: file.name, size: body.size, type, key: json.key }),
      });
      if (!saved.ok) return setState("Файл загрузился, но не сохранился. Попробуйте ещё раз.");
      setState("idle");
      router.refresh();
    } catch {
      setState("Ошибка загрузки.");
    }
  }

  return (
    <div>
      <label className="btn ghost" style={{ cursor: "pointer" }}>
        {state === "busy" ? "Загружаю…" : label}
        <input type="file" hidden disabled={state === "busy" || disabled} onChange={onPick}
          accept={kind === "model" ? ".stl,.3mf" : "image/*"} />
      </label>
      {state !== "idle" && state !== "busy" && <p className="error">{state}</p>}
    </div>
  );
}
