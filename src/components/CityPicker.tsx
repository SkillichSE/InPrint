"use client";
import { useEffect, useRef, useState } from "react";
import type * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CITIES, canonCity, sameCity } from "@/lib/cities";

type Props = {
  value?: string; defaultValue?: string; onChange?: (city: string) => void;
  /** Города печатников (с повторами): на карте видно, сколько их где. Без этого списка «Любой» не предлагается. */
  printerCities?: string[]; name?: string;
};

export default function CityPicker({ value, defaultValue = "", onChange, printerCities, name }: Props) {
  const [inner, setInner] = useState(canonCity(defaultValue));
  const city = canonCity(value ?? inner);
  const select = (c: string) => { setInner(c); onChange?.(c); };
  const pick = useRef(select);
  pick.current = select;

  const box = useRef<HTMLDivElement>(null);
  const draw = useRef<() => void>(() => {});
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const count = (c: string) => (printerCities ?? []).filter((x) => sameCity(x, c)).length;
  const known = CITIES.map(([n]) => n);
  const names = [...new Set([...known, ...[...(printerCities ?? []), city].filter(Boolean).map(canonCity)])];

  useEffect(() => {
    if (!open) return;
    let dead = false;
    let map: L.Map | undefined;
    let resize: ResizeObserver | undefined;
    import("leaflet").then((leaflet) => {
      if (dead || !box.current) return;
      map = leaflet.map(box.current, { scrollWheelZoom: false });
      map.fitBounds(leaflet.latLngBounds(CITIES.map(([, a, b]) => [a, b] as [number, number])), { padding: [12, 12] });
      leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 12, attribution: "© OpenStreetMap" }).addTo(map);
      const layer = leaflet.layerGroup().addTo(map);
      draw.current = () => {
        layer.clearLayers();
        for (const [n, lat, lng] of CITIES) {
          const on = box.current!.dataset.city === n;
          const has = count(n);
          leaflet.circleMarker([lat, lng], {
            radius: on ? 10 : has ? 8 : 5, weight: 2, color: on || has ? "#12794f" : "#6b706b",
            fillColor: on ? "#24b47e" : has ? "#9fe0c4" : "#ffffff", fillOpacity: 1, bubblingMouseEvents: false,
          }).bindTooltip(has ? `${n}: печатников ${has}` : n, { permanent: on, direction: "top" })
            .on("click", () => pick.current(n)).addTo(layer);
        }
      };
      draw.current();
      resize = new ResizeObserver(() => map?.invalidateSize());
      resize.observe(box.current);
    }).catch(() => !dead && setFailed(true));
    return () => { dead = true; draw.current = () => {}; resize?.disconnect(); map?.remove(); };
  }, [open]);

  useEffect(() => { draw.current(); }, [city, printerCities?.join()]);

  return (
    <div className="city-picker">
      <select aria-label="Город" value={city} onChange={(e) => select(e.target.value)}>
        <option value="">{printerCities ? "Любой город" : "Выберите город"}</option>
        {names.map((c) => <option key={c} value={c}>{c}{count(c) ? ` (печатников: ${count(c)})` : ""}</option>)}
      </select>
      {name && <input type="hidden" name={name} value={city} />}
      <button type="button" className="linkbtn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Скрыть карту" : "Выбрать на карте"}</button>
      {open && !failed && <div ref={box} data-city={city} className="city-map" />}
      {failed && <p className="muted">Карта не загрузилась, выберите город из списка.</p>}
    </div>
  );
}
