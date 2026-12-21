"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, Upload, X } from "lucide-react";
import { placeOrder } from "@/app/actions";
import { COLORS, MATERIALS } from "@/lib/types";
import { PrinterGlyph } from "./Logo";

export type PrinterOption = {
  id: string; name: string; model: string; city: string; photo: string | null; badges: string[];
  materials: string[]; colors: string[]; price: number | null; rating: { average: number; count: number } | null;
};
type Values = { type: string; description: string; color: string; material: string; deadline: string; city: string; printer_id: string; show_in_feed: boolean };
type Props = {
  printers: PrinterOption[];
  guest?: boolean;
  city?: string | null;
  printerId?: string;
  type?: string;
  like?: { title: string | null; material: string | null; printer_id: string | null } | null;
};

const TYPES = [
  { value: "stl", title: "Есть модель STL", hint: "Печатник подготовит к печати" },
  { value: "3mf", title: "Есть файл 3MF", hint: "Уже готов к печати" },
  { value: "prompt", title: "Нет модели", hint: "Сделаем по описанию" },
];
const MAX_SIZE = 30 * 1024 * 1024;
const DRAFT = "order_draft";

/** Файл гостя переживает вход по почте: localStorage файлы не хранит, поэтому IndexedDB. */
function fileStore<T>(run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DRAFT, 1);
      open.onupgradeneeded = () => open.result.createObjectStore("files");
      open.onerror = () => resolve(undefined);
      open.onsuccess = () => {
        const req = run(open.result.transaction("files", "readwrite").objectStore("files"));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      };
    } catch { resolve(undefined); }
  });
}

async function upload(orderId: number, file: File) {
  const res = await fetch("/api/upload", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "model", orderId, name: file.name, size: file.size, type: "application/octet-stream" }),
  });
  if (!res.ok) throw new Error();
  const { url } = await res.json();
  const put = await fetch(url, { method: "PUT", body: file, headers: { "content-type": "application/octet-stream" } });
  if (!put.ok) throw new Error();
}

export default function OrderForm({ printers, guest = false, city, printerId, type, like }: Props) {
  const router = useRouter();
  const preset = printers.find((p) => p.id === (printerId ?? like?.printer_id));
  const [v, setV] = useState<Values>({
    type: type ?? "stl",
    description: like ? `Хочу такое же, как в работе «${like.title}». ` : "",
    color: COLORS.find((c) => preset?.colors.includes(c.hex))?.name ?? COLORS[0].name,
    material: like?.material ?? preset?.materials[0] ?? "PLA",
    deadline: "", city: preset?.city ?? city ?? "", printer_id: preset?.id ?? "", show_in_feed: false,
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [orphan, setOrphan] = useState<number | null>(null); // заказ создан, а файл не загрузился
  const [restored, setRestored] = useState(false);
  const touched = useRef(false);
  const set = (patch: Partial<Values>) => { touched.current = true; setV((old) => ({ ...old, ...patch })); };

  // Восстанавливаем черновик. Явный выбор из адреса (печатник, тип, работа) важнее черновика.
  useEffect(() => {
    if (printerId || like) return;
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
      if (!saved) return;
      setV((old) => ({ ...old, ...saved, ...(type ? { type } : {}) }));
      setRestored(true);
      fileStore<File>((s) => s.get("model")).then((f) => f && setFile(f));
    } catch {}
  }, [printerId, like, type]);

  useEffect(() => {
    if (!touched.current) return;
    try { localStorage.setItem(DRAFT, JSON.stringify(v)); } catch {}
  }, [v]);

  const cities = [...new Set(printers.map((p) => p.city).filter(Boolean))].sort();
  const hex = COLORS.find((c) => c.name === v.color)?.hex ?? "";
  const matches = printers.filter((p) => p.colors.includes(hex) && p.materials.includes(v.material) && (!v.city || p.city === v.city));
  const chosen = matches.find((p) => p.id === v.printer_id);
  const needsFile = v.type !== "prompt";

  function pick(f: File | undefined | null) {
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase();
    if (ext !== "stl" && ext !== "3mf") return setError("Нужен файл STL или 3MF.");
    if (f.size > MAX_SIZE) return setError("Файл больше 30 МБ.");
    setError("");
    setFile(f);
    set({ type: ext });
    fileStore((s) => s.put(f, "model"));
  }
  function dropFile() {
    setFile(null);
    fileStore((s) => s.delete("model"));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!v.description.trim()) return setError("Опишите, что нужно напечатать.");
    if (!chosen) return setError("Выберите печатника.");
    setError("");
    if (guest) {
      try { localStorage.setItem(DRAFT, JSON.stringify(v)); } catch {}
      return router.push("/login");
    }
    setBusy(true);
    const data = new FormData();
    Object.entries(v).forEach(([k, val]) => data.set(k, typeof val === "boolean" ? (val ? "on" : "") : val));
    const result = await placeOrder(data).catch(() => null);
    if (!result?.id) {
      setBusy(false);
      return setError("Заказ не создался. Попробуйте ещё раз.");
    }
    try { localStorage.removeItem(DRAFT); } catch {}
    if (file && needsFile) {
      try { await upload(result.id, file); } catch { return setOrphan(result.id); }
    }
    fileStore((s) => s.delete("model"));
    router.push(`/orders/${result.id}`);
  }

  if (orphan) {
    return (
      <div className="panel of">
        <p className="error">Заказ № {orphan} создан, но файл не загрузился.</p>
        <Link href={`/orders/${orphan}`} className="btn">Открыть заказ и прикрепить файл</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="panel of" noValidate>
      {restored && <p className="notice">Вернули то, что вы заполняли. Проверьте и отправьте.</p>}

      <section>
        <h3><b>1</b>Что печатаем</h3>
        <div className="of-types">
          {TYPES.map((t) => (
            <label key={t.value} className="of-option">
              <input type="radio" name="type" checked={v.type === t.value} onChange={() => set({ type: t.value })} />
              <strong>{t.title}</strong><span className="muted">{t.hint}</span>
            </label>
          ))}
        </div>
        {needsFile && (file ? (
          <div className="of-file">
            <span>{file.name} <span className="muted">{(file.size / 1024 / 1024).toFixed(1)} МБ</span></span>
            <button type="button" className="icon-btn" onClick={dropFile} aria-label="Убрать файл"><X size={16} /></button>
          </div>
        ) : (
          <label className="of-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}>
            <Upload size={22} />
            <span><strong>Перетащите файл или выберите</strong><br /><span className="muted">STL или 3MF до 30 МБ, можно добавить позже</span></span>
            <input type="file" accept=".stl,.3mf" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        ))}
        <textarea rows={3} aria-label="Описание заказа" value={v.description} onChange={(e) => set({ description: e.target.value })}
          placeholder={needsFile ? "Что это, сколько штук, что важно" : "Что нужно сделать: размеры, назначение, ссылки на фото-примеры"} />
      </section>

      <section>
        <h3><b>2</b>Параметры</h3>
        <div className="of-row">
          <span className="of-label">Цвет: {v.color}</span>
          <div className="of-chips">
            {COLORS.map((c) => (
              <button type="button" key={c.hex} title={c.name} aria-label={c.name} aria-pressed={v.color === c.name}
                className={v.color === c.name ? "color on" : "color"} style={{ background: c.hex }} onClick={() => set({ color: c.name })} />
            ))}
          </div>
        </div>
        <div className="of-row">
          <span className="of-label">Материал</span>
          <div className="of-chips">
            {MATERIALS.map((m) => (
              <button type="button" key={m} aria-pressed={v.material === m} className={v.material === m ? "chip on" : "chip"} onClick={() => set({ material: m })}>{m}</button>
            ))}
          </div>
        </div>
        <div className="grid-2">
          <label className="of-label">Город
            <select value={v.city} onChange={(e) => set({ city: e.target.value })}>
              <option value="">Любой</option>
              {[...new Set([...cities, v.city].filter(Boolean))].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="of-label">Нужно к (необязательно)
            <input type="date" value={v.deadline} onChange={(e) => set({ deadline: e.target.value })} />
          </label>
        </div>
      </section>

      <section>
        <h3><b>3</b>Печатник</h3>
        {matches.length ? (
          <div className="of-printers">
            {matches.map((p) => (
              <label key={p.id} className="of-option of-printer">
                <input type="radio" name="printer_id" checked={v.printer_id === p.id} onChange={() => set({ printer_id: p.id })} />
                <span className="of-photo">{p.photo ? <img src={p.photo} alt="" /> : <PrinterGlyph size={28} />}</span>
                <span className="of-info">
                  <strong>{p.name}{p.badges.map((bg) => <span key={bg} className="badge badge-accent">{bg}</span>)}</strong>
                  <span className="muted">{p.model} · {p.city}</span>
                  <span className="muted">{p.price != null ? `${p.price} ₸ за грамм` : "Цена по договорённости"}</span>
                </span>
                <span className="of-side">
                  {p.rating && <span className="rating"><Star size={14} fill="currentColor" />{p.rating.average.toFixed(1)} ({p.rating.count})</span>}
                  <Link href={`/printers/${p.id}`} target="_blank" className="linkbtn">Профиль</Link>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="muted">{printers.length ? "Под эти цвет, материал и город свободных печатников нет. Измените параметры." : "Сейчас нет свободных печатников. Попробуйте позже."}</p>
        )}
      </section>

      <footer className="of-footer">
        <label className="check"><input type="checkbox" checked={v.show_in_feed} onChange={(e) => set({ show_in_feed: e.target.checked })} /> Можно показать готовую работу в ленте</label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Отправляю…" : guest ? "Войти и отправить заказ" : "Отправить заказ"}</button>
        <span className="muted">{chosen ? `${chosen.name} назовёт цену, вы подтвердите её перед печатью.` : "Цену назовёт печатник, оплата при получении."}</span>
      </footer>
    </form>
  );
}
