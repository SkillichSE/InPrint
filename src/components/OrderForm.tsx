"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, Upload, X } from "lucide-react";
import { placeOrder } from "@/app/actions";
import { FINISHES, estimate, filamentKey, gramsFor, nearestShades, swatch, type Filament } from "@/lib/filament";
import { COLORS, MATERIALS } from "@/lib/types";
import { canonCity, sameCity } from "@/lib/cities";
import CityPicker from "./CityPicker";
import DatePicker from "./DatePicker";
import ModelCanvas, { type Stats } from "./ModelCanvas";
import { PrinterGlyph } from "./Logo";
import Spool from "./Spool";

export type PrinterOption = {
  id: string; name: string; model: string; city: string; photo: string | null; badges: string[];
  filaments: Filament[]; amsSlots: number; bed: number[]; startFee: number | null; colorFee: number | null; hourFee: number | null; rating: { average: number; count: number } | null;
};
type Values = { type: string; description: string; colors: string[]; finish: string; material: string; quantity: number; deadline: string; city: string; printer_id: string; show_in_feed: boolean; colorNote: string };
type Props = {
  printers: PrinterOption[];
  guest?: boolean;
  city?: string | null;
  printerId?: string;
  type?: string;
  like?: { title: string | null; material: string | null; printer_id: string | null } | null;
};

const MAX_SIZE = 30 * 1024 * 1024;
const DRAFT = "order_draft";
// Когда свободных катушек нет совсем, заказчик всё равно видит, из чего выбирать
const CATALOG: Filament[] = MATERIALS.flatMap((material) => FINISHES.flatMap((finish) => COLORS.map((c) => ({ material, finish, hex: c.hex, name: c.name, price: null }))));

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
  const info = { kind: "model", orderId, name: file.name, size: file.size, type: "application/octet-stream" };
  const api = (method: string, body: object) => fetch("/api/upload", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const res = await api("POST", info);
  if (!res.ok) throw new Error();
  const { url, key } = await res.json();
  const put = await fetch(url, { method: "PUT", body: file, headers: { "content-type": "application/octet-stream" } });
  if (!put.ok) throw new Error();
  if (!(await api("PUT", { ...info, key })).ok) throw new Error();
}

export default function OrderForm({ printers, guest = false, city, printerId, type, like }: Props) {
  const router = useRouter();
  const preset = printers.find((p) => p.id === (printerId ?? like?.printer_id));
  const [v, setV] = useState<Values>({
    type: type ?? "stl",
    description: like ? `Хочу такое же, как в работе «${like.title}». ` : "",
    ...(() => {
      const all = (preset ? [preset] : printers).flatMap((p) => p.filaments);
      const f = all.find((x) => x.material === like?.material) ?? all[0];
      return { material: f?.material ?? "PLA", finish: f?.finish ?? "Обычный", colors: f ? [f.name] : [] };
    })(), quantity: 1,
    deadline: "", city: canonCity(preset?.city ?? city ?? ""), printer_id: preset?.id ?? "", show_in_feed: false, colorNote: "",
  });
  const [multiMode, setMulti] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState(false);
  const [orphan, setOrphan] = useState<number | null>(null);
  const [restored, setRestored] = useState(false);
  const touched = useRef(false);
  const autofill = useRef(false);
  const set = (patch: Partial<Values>) => { touched.current = true; setError(""); setV((old) => ({ ...old, ...patch })); };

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

  useEffect(() => {
    let dead = false;
    setBuffer(null); setStats(null);
    file?.arrayBuffer().then((b) => !dead && setBuffer(b));
    return () => { dead = true; };
  }, [file]);

  const needsFile = v.type !== "prompt";
  const inCity = printers.filter((p) => !v.city || sameCity(p.city, v.city));
  const local = inCity.flatMap((p) => p.filaments);
  const all = printers.flatMap((p) => p.filaments);
  const stock = [...new Map((local.length ? local : all.length ? all : CATALOG).map((f) => [filamentKey(f), f])).values()];
  const materials = [...new Set(stock.map((f) => f.material))];
  const finishes = [...new Set(stock.filter((f) => f.material === v.material).map((f) => f.finish))];
  const shades = [...new Map(stock.filter((f) => f.material === v.material && f.finish === v.finish).map((f) => [f.name, f])).values()];
  const grams = needsFile && stats && stats.cm3 > 0 ? gramsFor(stats.cm3, v.material) * v.quantity : 0;
  // Почему печатник не подходит. Пустая строка значит подходит
  const problem = (p: PrinterOption) => {
    const missing = v.colors.filter((c) => !p.filaments.some((f) => f.material === v.material && f.finish === v.finish && f.name === c));
    if (missing.length) return `Нет в наличии: ${missing.join(", ")} (${v.material}, ${v.finish.toLowerCase()})`;
    if (v.colors.length <= p.amsSlots) return "";
    return p.amsSlots > 1 ? `Слотов AMS только ${p.amsSlots}` : "Печатник не отметил AMS в профиле";
  };
  const matches = inCity.filter((p) => v.colors.length > 0 && !problem(p));
  const listed = [...matches, ...inCity.filter((p) => !matches.includes(p))];
  const tooBig = (p: PrinterOption) => {
    if (!needsFile || !stats) return false;
    const model = [stats.x, stats.y, stats.z].sort((a, b) => a - b), bed = [...p.bed].sort((a, b) => a - b);
    return model.some((side, i) => side > bed[i]);
  };
  const chosen = matches.find((p) => p.id === v.printer_id);
  const preview = shades.find((f) => f.name === v.colors[0])?.hex;

  const spools = (needsFile && stats?.spools) || [];
  const maxSlots = Math.max(1, ...inCity.map((p) => p.amsSlots));
  const multi = multiMode || v.colors.length > 1;
  const needsNote = v.colors.length > 1 && !(needsFile && spools.length > 1);

  // Выбранный пластик мог пропасть из наличия (сменили город) — переключаемся на то, что есть
  useEffect(() => {
    const ofMaterial = stock.filter((f) => f.material === v.material);
    const material = ofMaterial.length ? v.material : stock[0].material;
    const list = stock.filter((f) => f.material === material);
    const finish = list.some((f) => f.finish === v.finish) ? v.finish : list[0].finish;
    const names = list.filter((f) => f.finish === finish).map((f) => f.name);
    const kept = v.colors.filter((c) => names.includes(c));
    if (material !== v.material || finish !== v.finish || !kept.length || kept.length !== v.colors.length) {
      setV((old) => (old === v ? { ...old, material, finish, colors: kept.length ? kept : names.slice(0, 1) } : old));
    }
  }, [v.city, v.material, v.finish, v.colors]);

  function fromFile() {
    if (!spools.length) return;
    const type = spools.find((s) => s.type)?.type.toUpperCase() ?? "";
    const hint = `${type} ${spools[0].preset}`.toLowerCase();
    const wanted = MATERIALS.find((m) => type.startsWith(m));
    const material = stock.some((f) => f.material === wanted) ? wanted! : v.material;
    const list = stock.filter((f) => f.material === material);
    const look = /-cf/.test(hint) ? "Карбон" : /matte/.test(hint) ? "Матовый" : /silk/.test(hint) ? "Шёлк" : v.finish;
    const finish = list.some((f) => f.finish === look) ? look : list[0]?.finish ?? v.finish;
    const colors = nearestShades(spools.map((s) => s.hex), list.filter((f) => f.finish === finish));
    if (colors.length) set({ material, finish, colors });
  }
  useEffect(() => {
    if (!autofill.current || !stats) return;
    autofill.current = false;
    fromFile();
  }, [stats]);

  function choose(material: string, finish?: string) {
    const list = stock.filter((f) => f.material === material);
    const next = finish ?? (list.some((f) => f.finish === v.finish) ? v.finish : list[0]?.finish ?? v.finish);
    const names = list.filter((f) => f.finish === next).map((f) => f.name);
    const kept = v.colors.filter((c) => names.includes(c));
    set({ material, finish: next, colors: kept.length ? kept : names.slice(0, 1) });
  }
  function toggleColor(name: string) {
    if (!multi) return set({ colors: [name] });
    if (v.colors.includes(name)) return v.colors.length > 1 ? set({ colors: v.colors.filter((c) => c !== name) }) : undefined;
    set({ colors: [...v.colors, name] });
  }

  function pick(f: File | undefined | null) {
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase();
    if (ext !== "stl" && ext !== "3mf") return setError("Нужен файл STL или 3MF.");
    if (f.size > MAX_SIZE) return setError("Файл больше 30 МБ.");
    setError("");
    setFile(f);
    autofill.current = true;
    set({ type: ext });
    fileStore((s) => s.put(f, "model"));
  }
  function dropFile() {
    setFile(null);
    fileStore((s) => s.delete("model"));
  }

  function priceLine(p: PrinterOption) {
    const total = grams ? estimate(p, v.material, v.finish, v.colors, grams) : null;
    const hour = p.hourFee ? ` + ${p.hourFee} ₸ за час печати` : "";
    if (total != null) return `≈ ${total} ₸${hour}`;
    const prices = p.filaments.filter((f) => f.material === v.material && f.finish === v.finish && v.colors.includes(f.name)).map((f) => f.price);
    return prices.length && prices.every((x) => x != null) ? `от ${Math.min(...(prices as number[]))} ₸ за грамм${hour}` : "Цена по договорённости";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!v.description.trim() && !(needsFile && file)) return setError(needsFile ? "Прикрепите файл или опишите, что нужно напечатать." : "Опишите, что нужно напечатать.");
    if (needsNote && !v.colorNote.trim()) return setError("Напишите, какую часть каким цветом печатать (поле под цветами).");
    if (!chosen) return setError("Выберите печатника.");
    setError("");
    if (guest) {
      try { localStorage.setItem(DRAFT, JSON.stringify(v)); } catch {}
      return router.push("/login");
    }
    setBusy(true);
    const data = new FormData();
    Object.entries(v).forEach(([k, val]) => {
      if (k === "colorNote") return;
      if (Array.isArray(val)) val.forEach((x) => data.append(k, x));
      else data.set(k, typeof val === "boolean" ? (val ? "on" : "") : String(val));
    });
    data.set("description", [
      v.description.trim() || `Печать по файлу ${file?.name}`,
      v.colors.length > 1 && v.colorNote.trim() && `Цвета по частям: ${v.colorNote.trim()}`,
      v.quantity > 1 && `Количество: ${v.quantity} шт.`,
    ].filter(Boolean).join("\n"));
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
      <div className="panel narrow">
        <p className="error">Заказ № {orphan} создан, но файл не загрузился.</p>
        <Link href={`/orders/${orphan}`} className="btn">Открыть заказ и прикрепить файл</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="panel of" noValidate>
      {restored && <p className="notice">Вернули то, что вы заполняли. Проверьте и отправьте.</p>}

      <div className="of-col">
      <section>
        <h3><b>1</b>Что печатаем</h3>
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
        {needsFile && file && buffer && (
          <>
            <ModelCanvas buffer={buffer} format={file.name.split(".").pop()!.toLowerCase()} color={preview} finish={v.finish} onStats={setStats} />
            {stats && (
              <div className="metrics">
                <div className="metric"><span>Размер, мм</span><b>{stats.x.toFixed(0)}×{stats.y.toFixed(0)}×{stats.z.toFixed(0)}</b></div>
                {grams > 0 && <div className="metric main"><span>Вес пластика</span><b>≈ {grams} г</b></div>}
              </div>
            )}
          </>
        )}
        <button type="button" className="linkbtn of-toggle" onClick={() => set({ type: needsFile ? "prompt" : "stl" })}>
          {needsFile ? "Нет модели? Опишу словами" : "← У меня есть файл модели"}
        </button>
        <label className="of-label">Количество, шт.
          <input type="number" min={1} max={500} value={v.quantity} onChange={(e) => set({ quantity: Math.min(500, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} />
        </label>
        <textarea rows={3} aria-label="Описание заказа" value={v.description} onChange={(e) => set({ description: e.target.value })}
          placeholder={needsFile ? "Комментарий (необязательно): что это, что важно" : "Что нужно сделать: размеры, назначение, ссылки на фото-примеры"} />
      </section>

      <section>
        <h3><b>2</b>Параметры</h3>
        {spools.length > 0 ? (
          <div className="from-file">
            <span>В файле {spools.length === 1 ? "один цвет" : `цветов: ${spools.length}`}{spools[0].type && `, ${spools[0].type}`}</span>
            {spools.map((c) => <i key={c.hex} className="color" title={c.hex} style={{ background: c.hex }} />)}
            <button type="button" className="linkbtn" onClick={fromFile}>Подобрать по файлу</button>
            <span className="muted">Подбираем ближайшие цвета из наличия, их можно поменять.</span>
          </div>
        ) : needsFile && file && stats ? (
          <p className="muted">В этом файле нет сведений о цвете и пластике, выберите сами.</p>
        ) : null}
        {!local.length && (
          <p className="muted">{all.length ? `В городе ${v.city} свободных катушек нет, показываем наличие из других городов.` : "Сейчас нет свободных печатников с пластиком. Выбор ниже из общего списка, отправить заказ пока некому."}</p>
        )}
        <div className="of-row">
          <span className="of-label">Материал</span>
          <div className="of-chips">
            {materials.map((m) => <button type="button" key={m} aria-pressed={v.material === m} className={v.material === m ? "chip on" : "chip"} onClick={() => choose(m)}>{m}</button>)}
          </div>
        </div>
        <div className="of-row">
          <span className="of-label">Вид пластика</span>
          <div className="of-chips">
            {finishes.map((x) => <button type="button" key={x} aria-pressed={v.finish === x} className={v.finish === x ? "chip on" : "chip"} onClick={() => choose(v.material, x)}>{x}</button>)}
          </div>
        </div>
        <div className="of-row">
          <span className="of-label">Сколько цветов</span>
          <div className="of-chips">
            <button type="button" aria-pressed={!multi} className={!multi ? "chip on" : "chip"} onClick={() => { setMulti(false); set({ colors: v.colors.slice(0, 1) }); }}>Один</button>
            <button type="button" aria-pressed={multi} className={multi ? "chip on" : "chip"} onClick={() => setMulti(true)}>Несколько (AMS)</button>
          </div>
          {multi && <span className="muted">{maxSlots > 1 ? `Отметьте катушки, до ${maxSlots} цветов.` : "Ни один печатник в этом городе не отметил AMS в профиле."}</span>}
        </div>
        <div className="of-row">
          <span className="of-label">Цвет: {v.colors.join(" + ") || "не выбран"}</span>
          <div className="reels">
            {shades.map((c) => (
              <button type="button" key={c.name} aria-pressed={v.colors.includes(c.name)} className={v.colors.includes(c.name) ? "reel-btn on" : "reel-btn"} onClick={() => toggleColor(c.name)}>
                <Spool hex={c.hex} finish={c.finish} />{c.name}
              </button>
            ))}
          </div>
        </div>
        {v.colors.length > 1 && (
          <label className="of-label">Что каким цветом{needsNote ? "" : " (необязательно)"}
            <textarea rows={2} value={v.colorNote} maxLength={500} placeholder={`Например: корпус ${v.colors[0].toLowerCase()}, буквы ${v.colors[1].toLowerCase()}`} onChange={(e) => set({ colorNote: e.target.value })} />
          </label>
        )}
        <div className="of-row">
          <span className="of-label">Город</span>
          <CityPicker value={v.city} printerCities={printers.map((p) => p.city).filter(Boolean)} onChange={(c) => set({ city: c })} />
        </div>
        <div className="of-row">
          <span className="of-label">Нужно к (необязательно)</span>
          <DatePicker value={v.deadline} onChange={(deadline) => set({ deadline })} />
        </div>
      </section>

      </div>

      <div className="of-col of-right">
      <section>
        <h3><b>3</b>Печатник</h3>
        {!matches.length && <p className="muted">{inCity.length ? "Под этот выбор пока никто не подходит, причина указана у каждого." : "В этом городе сейчас нет свободных печатников."}</p>}
        {listed.length > 0 && (
          <div className="of-printers">
            {listed.map((p) => (
              <label key={p.id} className={problem(p) ? "of-option of-printer off" : "of-option of-printer"}>
                <input type="radio" name="printer_id" disabled={!!problem(p)} checked={chosen?.id === p.id} onChange={() => set({ printer_id: p.id })} />
                <span className="of-photo">{p.photo ? <img src={p.photo} alt="" /> : <PrinterGlyph size={28} />}</span>
                <span className="of-info">
                  <strong>{p.name}{p.badges.map((bg) => <span key={bg} className="badge badge-accent">{bg}</span>)}</strong>
                  <span className="muted">{p.model} · {p.city}</span>
                  {problem(p) ? <span className="why">{problem(p)}</span> : <span className="price">{priceLine(p)}</span>}
                  {tooBig(p) && <span className="why">Модель не влезет на стол целиком ({p.bed.join("×")} мм)</span>}
                </span>
                <span className="of-side">
                  {p.rating && <span className="rating"><Star size={14} fill="currentColor" />{p.rating.average.toFixed(1)} ({p.rating.count})</span>}
                  <Link href={`/printers/${p.id}`} target="_blank" className="linkbtn">Профиль</Link>
                </span>
              </label>
            ))}
          </div>
        )}
      </section>

      <footer className="of-footer">
        <label className="check"><input type="checkbox" checked={v.show_in_feed} onChange={(e) => set({ show_in_feed: e.target.checked })} /> Можно показать готовую работу в ленте</label>
        {chosen && <div className="total"><span>{chosen.name}</span><b>{priceLine(chosen)}</b></div>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className={busy ? "btn busy" : "btn"} disabled={busy}>{busy ? "Отправляю…" : guest ? "Войти и отправить заказ" : "Отправить заказ"}</button>
        <span className="muted">Точную цену назовёт печатник, вы подтвердите её перед печатью.</span>
      </footer>
      </div>
    </form>
  );
}
