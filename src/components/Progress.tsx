"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Полоса сверху сразу после клика по ссылке, пока грузится следующая страница. */
export default function Progress() {
  const key = `${usePathname()}?${useSearchParams()}`;
  const [on, setOn] = useState(false);
  useEffect(() => setOn(false), [key]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a");
      if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || a.target === "_blank" || a.pathname.startsWith("/api/")) return;
      if (a.origin !== location.origin || (a.pathname === location.pathname && a.search === location.search)) return;
      setOn(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), 15000);
    };
    document.addEventListener("click", click, true);
    return () => { document.removeEventListener("click", click, true); clearTimeout(timer); };
  }, []);
  return on ? <div className="progress" role="progressbar" aria-label="Загрузка" /> : null;
}
