"use client";
import SubmitButton from "@/components/SubmitButton";
import { useState } from "react";
import Spool from "@/components/Spool";
import { X } from "lucide-react";
import { savePrinter } from "@/app/actions";
import { COLORS, MATERIALS, type Printer } from "@/lib/types";
import { FINISHES, filamentsOf, type Filament } from "@/lib/filament";

export default function PrinterForm({ printer }: { printer: Printer | null }) {
  const [stock, setStock] = useState<Filament[]>(printer ? filamentsOf(printer) : []);
  const [draft, setDraft] = useState<Filament>({ material: "PLA", finish: "Обычный", hex: "#111111", name: "Чёрный", price: null });
  const [ams, setAms] = useState(printer?.has_ams ?? false);
  const patch = (p: Partial<Filament>) => setDraft((d) => ({ ...d, ...p }));
  const same = (f: Filament) => f.material === draft.material && f.finish === draft.finish && f.name === draft.name.trim();
  const add = () => draft.name.trim() && setStock((s) => [...s.filter((f) => !same(f)), { ...draft, name: draft.name.trim() }]);
  const setPrice = (i: number, v: string) => setStock((s) => s.map((f, n) => (n === i ? { ...f, price: v === "" ? null : Number(v) } : f)));

  return (
    <form action={savePrinter} className="panel form">
      <label>Модель принтера<input name="model" required defaultValue={printer?.model ?? ""} /></label>
      <div className="grid-3">
        <label>Стол X, мм<input name="bed_x" type="number" min={50} defaultValue={printer?.bed_x ?? 256} /></label>
        <label>Стол Y, мм<input name="bed_y" type="number" min={50} defaultValue={printer?.bed_y ?? 256} /></label>
        <label>Высота Z, мм<input name="bed_z" type="number" min={50} defaultValue={printer?.bed_z ?? 256} /></label>
      </div>

      <fieldset>
        <legend>Филамент в наличии и ваша цена за грамм</legend>
      <label className="check"><input type="checkbox" name="has_ams" checked={ams} onChange={(e) => setAms(e.target.checked)} /> Есть AMS (печать в несколько цветов)</label>
      {ams && <label>Сколько слотов AMS<input name="ams_slots" type="number" min={2} max={16} defaultValue={printer?.ams_slots ?? 4} /></label>}
        <input type="hidden" name="filaments" value={JSON.stringify(stock)} />
        {stock.length ? (
          <ul className="stock">
            {stock.map((f, i) => (
              <li key={`${f.material}${f.finish}${f.name}`}>
                <Spool hex={f.hex} finish={f.finish} />
                <span>{f.name}<span className="muted"> {f.material}, {f.finish.toLowerCase()}</span></span>
                <input type="number" min={0} aria-label={`Цена за грамм: ${f.name}`} placeholder="₸/г" value={f.price ?? ""} onChange={(e) => setPrice(i, e.target.value)} />
                <button type="button" className="icon-btn" aria-label={`Убрать: ${f.name}`} onClick={() => setStock((s) => s.filter((_, n) => n !== i))}><X size={16} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Добавьте хотя бы одну катушку.</p>}

        <div className="spool">
          <label>Материал<select value={draft.material} onChange={(e) => patch({ material: e.target.value })}>{MATERIALS.map((m) => <option key={m}>{m}</option>)}</select></label>
          <div className="of-chips">
            {FINISHES.map((x) => <button type="button" key={x} aria-pressed={draft.finish === x} className={draft.finish === x ? "chip on" : "chip"} onClick={() => patch({ finish: x })}>{x}</button>)}
          </div>
          <div className="reels">
            {COLORS.map((c) => (
              <button type="button" key={c.hex} aria-pressed={draft.hex === c.hex} className={draft.hex === c.hex ? "reel-btn on" : "reel-btn"} onClick={() => patch({ hex: c.hex, name: c.name })}>
                <Spool hex={c.hex} finish={draft.finish} />{c.name}
              </button>
            ))}
            <label className="reel-btn"><input type="color" className="color-any" value={draft.hex} onChange={(e) => patch({ hex: e.target.value, name: `Свой ${e.target.value}` })} />Свой оттенок</label>
          </div>
          <div className="grid-2">
            <label>Название цвета<input value={draft.name} maxLength={40} onChange={(e) => patch({ name: e.target.value })} /></label>
            <label>Цена за грамм, ₸<input type="number" min={0} value={draft.price ?? ""} onChange={(e) => patch({ price: e.target.value === "" ? null : Number(e.target.value) })} /></label>
          </div>
          <button type="button" className="btn ghost" onClick={add}>Добавить катушку</button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Ваши ставки</legend>
        <div className="grid-3">
          <label>Запуск печати, ₸<input name="start_fee" type="number" min={0} defaultValue={printer?.start_fee ?? ""} /></label>
          <label>Час печати, ₸<input name="price_per_hour" type="number" min={0} defaultValue={printer?.price_per_hour ?? ""} /></label>
          {ams && <label>Каждый доп. цвет, ₸<input name="color_fee" type="number" min={0} defaultValue={printer?.color_fee ?? ""} /></label>}
        </div>
      </fieldset>

      <div className="grid-2">
        <label>Район<input name="district" defaultValue={printer?.district ?? ""} /></label>
        <label>Адрес самовывоза<input name="pickup_address" defaultValue={printer?.pickup_address ?? ""} /></label>
      </div>
      <label className="check"><input type="checkbox" name="allow_feed" defaultChecked={printer?.allow_feed ?? true} /> Разрешаю показывать мои завершённые заказы в ленте</label>
      <SubmitButton className="btn" disabled={!stock.length}>Сохранить принтер</SubmitButton>
      {!stock.length && <p className="muted">Чтобы сохранить, добавьте катушку.</p>}
    </form>
  );
}
