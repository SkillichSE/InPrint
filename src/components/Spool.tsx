import { swatch } from "@/lib/filament";

// Катушка, вид сбоку: два фланца и намотанный пластик. Полосы позади показывают прозрачность
export default function Spool({ hex, finish = "Обычный", small, title }: { hex: string; finish?: string; small?: boolean; title?: string }) {
  return (
    <span className={small ? "reel sm" : "reel"} title={title} aria-hidden="true">
      <i style={{ background: `linear-gradient(#0006, #fff3 30%, transparent 55%, #0007), repeating-linear-gradient(90deg, transparent 0 2px, #0003 2px 3px), ${swatch(hex, finish)}` }} />
    </span>
  );
}
