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

// Клиент выбирает задачу, а не марку пластика
const PURPOSES = [
  { label: "Для дома", hint: "игрушки, декор, держатели", materials: ["PLA", "PETG"] },
  { label: "Для улицы", hint: "солнце, дождь, мороз", materials: ["ASA", "PETG", "ABS"] },
  { label: "Прочная", hint: "нагрузка и нагрев", materials: ["PETG", "ABS", "PA", "PC"] },
  { label: "Гибкая", hint: "гнётся как резина", materials: ["TPU"] },
];
const STEPS = ["Деталь", "Печатник"];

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
  const [step, setStep] = useState(0);
  const [purpose, setPurpose] = useState("");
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
  // На стойке все катушки материала, вид пластика виден на самой катушке
  const shades = [...new Map(stock.filter((f) => f.material === v.material).map((f) => [`${f.finish}|${f.name}`, f])).values()];
  const grams = needsFile && stats && stats.cm3 > 0 ? gramsFor(stats.cm3, v.material) * v.quantity : 0;
  // Почему печатник не подходит. Пустая строка значит подходит
  const problem = (p: PrinterOption) => {
    const missing = v.colors.filter((c) => !p.filaments.some((f) => f.material === v.material && f.finish === v.finish && f.name === c));
    if (missing.length) return `Нет в наличии: ${missing.join(", ")} (${v.material}, ${v.finish.toLowerCase()})`;
    if (v.colors.length <= p.amsSlots) return "";
    return p.amsSlots > 1 ? `Слотов AMS только ${p.amsSlots}` : "Печатник не отметил AMS в профиле";
  };
  const tooBig = (p: PrinterOption) => {
    if (!needsFile || !stats) return false;
    const model = [stats.x, stats.y, stats.z].sort((a, b) => a - b), bed = [...p.bed].sort((a, b) => a - b);
    return model.some((side, i) => side > bed[i]);
  };
  const matches = inCity.filter((p) => v.colors.length > 0 && !problem(p) && !tooBig(p));
  const chosen = matches.find((p) => p.id === v.printer_id);
  const preview = shades.find((f) => f.finish === v.finish && f.name === v.colors[0])?.hex;

  const spools = (needsFile && stats?.spools) || [];
  const maxSlots = Math.max(1, ...inCity.map((p) => p.amsSlots));
  const multi = multiMode || v.colors.length > 1;
  const needsNote = v.colors.length > 1 && !(needsFile && spools.length > 1);
  // Объясняем, почему выбор цветов такой: показываем только то, что есть на катушках у печатников
  const colorCount = new Set(shades.map((f) => f.name)).size;
  const where = local.length && v.city ? `в городе ${v.city}` : "у печатников";
  const moreElsewhere = new Set(all.filter((f) => f.material === v.material).map((f) => f.name)).size > colorCount;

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
  function toggleColor(name: string, finish: string) {
    // Один заказ печатается одним видом пластика
    if (!multi || finish !== v.finish) return set({ colors: [name], finish });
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
    if (total != null) return `≈ ${total} ₸${p.hourFee ? " + время печати" : ""}`;
    const prices = p.filaments.filter((f) => f.material === v.material && f.finish === v.finish && v.colors.includes(f.name)).map((f) => f.price);
    return prices.length && prices.every((x) => x != null) ? `от ${Math.min(...(prices as number[]))} ₸ за грамм${hour}` : "Цену назовёт печатник";
  }

  // Что мешает пройти дальше указанного шага
  const blocker = (at: number): [number, string] | null => {
    if (at > 0 && !v.description.trim() && !(needsFile && file)) return [0, needsFile ? "Прикрепите файл модели или опишите вещь словами." : "Опишите, что нужно напечатать."];
    if (at > 0 && needsNote && !v.colorNote.trim()) return [0, "Напишите, какую часть каким цветом печатать."];
    return null;
  };
  function go(to: number) {
    const stop = blocker(to);
    setStep(stop ? stop[0] : to);
    setError(stop?.[1] ?? "");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step < 1) return go(1);
    if (blocker(1)) return go(1);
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

  const summary: [string, string][] = [
    ["Что", needsFile && file ? file.name : v.description.trim()],
    ["Цвет", v.colors.join(" + ")],
    ["Город", v.city],
    ["Печатник", chosen?.name ?? ""],
  ];
  const options = PURPOSES.map((x) => ({ ...x, material: x.materials.find((m) => materials.includes(m)) })).filter((x) => x.material);

  return (
    <form onSubmit={submit} className="panel of wiz" noValidate>
      <nav className="wiz-steps" aria-label="Шаги заказа">
        {STEPS.map((name, i) => (
          <button type="button" key={name} aria-current={step === i ? "step" : undefined} className={i <= step ? "done" : ""} onClick={() => go(i)}>{i + 1}. {name}</button>
        ))}
      </nav>

      <div className="of-col">
        {restored && <p className="notice">Вернули то, что вы заполняли.</p>}

        {step === 0 && (
          <section>
            <div className="wiz-pick two-up">
              <button type="button" aria-pressed={needsFile} onClick={() => set({ type: "stl" })}><b>Есть модель</b><span>загружу файл</span></button>
              <button type="button" aria-pressed={!needsFile} onClick={() => set({ type: "prompt" })}><b>Модели нет</b><span>опишу словами</span></button>
            </div>
            {needsFile && (file ? (
              <div className="of-file">
                <span>{file.name} <span className="muted">{(file.size / 1024 / 1024).toFixed(1)} МБ</span></span>
                <button type="button" className="icon-btn" onClick={dropFile} aria-label="Убрать файл"><X size={16} /></button>
              </div>
            ) : (
              <label className="of-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}>
                <Upload size={22} />
                <span><strong>Выберите файл модели</strong><br /><span className="muted">STL или 3MF до 30 МБ</span></span>
                <input type="file" accept=".stl,.3mf" onChange={(e) => pick(e.target.files?.[0])} />
              </label>
            ))}
            {needsFile && file && buffer && (
              <ModelCanvas buffer={buffer} format={file.name.split(".").pop()!.toLowerCase()} color={preview} finish={v.finish} onStats={setStats} />
            )}
            <textarea rows={3} aria-label="Описание заказа" value={v.description} onChange={(e) => set({ description: e.target.value })}
              placeholder={needsFile ? "Комментарий, если нужен" : "Что за вещь, какого размера, для чего"} />
            {!local.length && <p className="muted">{all.length ? `В городе ${v.city} сейчас нет пластика, показываем другие города.` : "Свободных печатников сейчас нет, отправить заказ пока некому."}</p>}
            <h3>Где будет вещь?</h3>
            <div className="wiz-pick">
              {options.map((x) => (
                <button type="button" key={x.label} aria-pressed={purpose ? purpose === x.label : x.material === v.material && x === options.find((o) => o.material === v.material)}
                  onClick={() => { setPurpose(x.label); choose(x.material!); }}><b>{x.label}</b><span>{x.hint}</span></button>
              ))}
            </div>
            <h3>Цвет <span className="muted">пластик {v.material}</span></h3>
            {spools.length > 0 && <button type="button" className="linkbtn of-toggle" onClick={fromFile}>Взять цвета из моего файла</button>}
            {all.length > 0 && (
              <p className="muted">
                Здесь только цвета из {v.material}, которые сейчас есть {where}.
                {colorCount === 1 && ` Сейчас это один цвет: ${shades[0].name.toLowerCase()}.`}
                {moreElsewhere && " В других городах выбор больше."}
              </p>
            )}
            {spools.length > 0 && (colorCount < spools.length || maxSlots < spools.length) && (
              <p className="notice" role="status">
                Цветов в вашем файле: {spools.length}{spools.map((s) => <span key={s.hex} className="file-dot" style={{ background: s.hex }} />)}.{" "}
                {colorCount < spools.length
                  ? `Из ${v.material} ${where} доступно меньше: ${colorCount}.`
                  : `Напечатать столько цветов за раз ${where} сейчас никто не может.`}{" "}
                Можно выбрать другой материал или город, либо заказать с меньшим числом цветов.
              </p>
            )}
            <div className="reels">
              {shades.map((c) => {
                const on = v.finish === c.finish && v.colors.includes(c.name);
                return (
                  <button type="button" key={c.finish + c.name} aria-pressed={on} className={on ? "reel-btn on" : "reel-btn"} onClick={() => toggleColor(c.name, c.finish)}>
                    <Spool hex={c.hex} finish={c.finish} />{c.name}{c.finish !== "Обычный" && <small>{c.finish.toLowerCase()}</small>}
                  </button>
                );
              })}
            </div>
            {maxSlots > 1 && (
              <label className="check"><input type="checkbox" checked={multi} onChange={(e) => { setMulti(e.target.checked); if (!e.target.checked) set({ colors: v.colors.slice(0, 1) }); }} /> Нужно несколько цветов</label>
            )}
            {v.colors.length > 1 && (
              <label className="of-label">Что каким цветом
                <textarea rows={2} value={v.colorNote} maxLength={500} placeholder={`Корпус ${v.colors[0].toLowerCase()}, буквы ${v.colors[1].toLowerCase()}`} onChange={(e) => set({ colorNote: e.target.value })} />
              </label>
            )}
            <div className="grid-2">
              <label className="of-label">Сколько штук
                <input type="number" min={1} max={500} value={v.quantity} onChange={(e) => set({ quantity: Math.min(500, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} />
              </label>
              <div className="of-row">
                <span className="of-label">Город</span>
                <CityPicker value={v.city} printerCities={printers.map((p) => p.city).filter(Boolean)} onChange={(c) => set({ city: c })} />
              </div>
            </div>
          </section>
        )}

        {step === 1 && (
          <section>
            {!matches.length && <p className="notice">Под ваш выбор сейчас никого нет. Попробуйте другой цвет или город.</p>}
            <div className="of-printers">
              {matches.map((p) => (
                <label key={p.id} className="of-option of-printer">
                  <input type="radio" name="printer_id" checked={chosen?.id === p.id} onChange={() => set({ printer_id: p.id })} />
                  <span className="of-photo">{p.photo ? <img src={p.photo} alt="" /> : <PrinterGlyph size={28} />}</span>
                  <span className="of-info">
                    <strong>{p.name}{p.badges.map((bg) => <span key={bg} className="badge badge-accent">{bg}</span>)}</strong>
                    <span className="price">{priceLine(p)}</span>
                    <Link href={`/printers/${p.id}`} target="_blank" className="muted">Работы и отзывы</Link>
                  </span>
                  {p.rating && <span className="rating"><Star size={14} fill="currentColor" />{p.rating.average.toFixed(1)} ({p.rating.count})</span>}
                </label>
              ))}
            </div>
            <div className="of-row">
              <span className="of-label">Нужно к дате (если важно)</span>
              <DatePicker value={v.deadline} onChange={(deadline) => set({ deadline })} />
            </div>
            <label className="check"><input type="checkbox" checked={v.show_in_feed} onChange={(e) => set({ show_in_feed: e.target.checked })} /> Можно показать готовую работу на сайте</label>
          </section>
        )}
      </div>

      <aside className="wiz-sum">
        <h3>Ваш заказ</h3>
        <dl>{summary.map(([k, val]) => <div key={k}><dt>{k}</dt><dd className={val ? "" : "muted"} title={val}>{val || "не выбрано"}</dd></div>)}</dl>
        {chosen && <b className="wiz-price">{priceLine(chosen)}</b>}
        {error && <p className="error" role="alert">{error}</p>}
        {step < 1 ? (
          <button type="button" className="btn" onClick={() => go(step + 1)}>Дальше</button>
        ) : (
          <button type="submit" className={busy ? "btn busy" : "btn"} disabled={busy || !chosen}>{busy ? "Отправляю…" : guest ? "Войти и заказать" : "Заказать"}</button>
        )}
        {step > 0 && <button type="button" className="linkbtn" onClick={() => go(step - 1)}>Назад</button>}
        {step === 1 && <span className="muted">Сейчас платить не нужно. Печатник назовёт точную цену, вы её подтвердите.</span>}
      </aside>
    </form>
  );
}
