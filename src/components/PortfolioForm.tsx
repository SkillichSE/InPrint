"use client";
import { useState } from "react";
import Uploader from "./Uploader";
import { MATERIALS } from "@/lib/types";

/** Работа в портфолио: печатник подтверждает, что печатал сам, и указывает автора модели и лицензию. */
export default function PortfolioForm() {
  const [m, setM] = useState({ title: "", model_author: "", license: "CC0", material: "PLA", own_work: false });
  return (
    <div className="panel form">
      <p className="muted">Работа появится в ленте после проверки администратором. Удалить её можно в любой момент.</p>
      <label>Название<input value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} /></label>
      <div className="grid-2">
        <label>Автор модели<input value={m.model_author} onChange={(e) => setM({ ...m, model_author: e.target.value })} /></label>
        <label>Лицензия модели
          <select value={m.license} onChange={(e) => setM({ ...m, license: e.target.value })}>
            <option>CC0</option><option>CC-BY</option><option>Своя модель</option><option>Модель художника сервиса</option>
          </select>
        </label>
      </div>
      <label>Материал
        <select value={m.material} onChange={(e) => setM({ ...m, material: e.target.value })}>{MATERIALS.map((x) => <option key={x}>{x}</option>)}</select>
      </label>
      <label className="check"><input type="checkbox" checked={m.own_work} onChange={(e) => setM({ ...m, own_work: e.target.checked })} /> Печатал сам</label>
      <Uploader kind="portfolio" label="Выбрать фото и добавить" meta={m} disabled={!m.title.trim() || !m.own_work} />
    </div>
  );
}
