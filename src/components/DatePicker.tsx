"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const long = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

export default function DatePicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const now = new Date();
  const today = iso(now);
  const start = value ? new Date(`${value}T00:00`) : now;
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const y = month.getFullYear(), m = month.getMonth();
  const blanks = (month.getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const after = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  const quick = (d: Date) => { onChange(iso(d)); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); };

  return (
    <div className="cal">
      <div className="of-chips">
        <button type="button" className={value ? "chip" : "chip on"} onClick={() => onChange("")}>Без срока</button>
        {[["Через 3 дня", 3], ["Через неделю", 7], ["Через 2 недели", 14]].map(([label, n]) => (
          <button type="button" key={n} className={value === iso(after(n as number)) ? "chip on" : "chip"} onClick={() => quick(after(n as number))}>{label}</button>
        ))}
      </div>
      <div className="cal-head">
        <button type="button" className="icon-btn" aria-label="Предыдущий месяц" disabled={iso(new Date(y, m, 0)) < today} onClick={() => setMonth(new Date(y, m - 1, 1))}><ChevronLeft size={16} /></button>
        <b aria-live="polite">{month.toLocaleDateString("ru-RU", { month: "long", year: "numeric" })}</b>
        <button type="button" className="icon-btn" aria-label="Следующий месяц" onClick={() => setMonth(new Date(y, m + 1, 1))}><ChevronRight size={16} /></button>
      </div>
      <div className="cal-grid">
        {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => <span key={d} className="muted">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <i key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = new Date(y, m, i + 1), id = iso(d);
          return (
            <button type="button" key={id} disabled={id < today} aria-pressed={id === value} aria-label={long(d)}
              className={id === value ? "on" : id === today ? "today" : undefined} onClick={() => onChange(id)}>{i + 1}</button>
          );
        })}
      </div>
      <span className="muted">{value ? `Нужно к ${long(new Date(`${value}T00:00`))}` : "Срок не указан"}</span>
    </div>
  );
}
