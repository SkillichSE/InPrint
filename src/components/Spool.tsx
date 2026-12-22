import { swatch } from "@/lib/filament";

// Катушка, вид сбоку: два фланца и намотанный пластик. Полосы позади показывают прозрачность
export default function Spool({ hex, finish }: { hex: string; finish: string }) {
  return (
    <span className="reel" aria-hidden="true">
      <i style={{ background: `repeating-linear-gradient(0deg, transparent 0 3px, #0002 3px 4px), ${swatch(hex, finish)}` }} />
    </span>
  );
}
