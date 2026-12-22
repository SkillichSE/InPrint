import { COLORS } from "@/lib/types";
import Spool from "./Spool";

export default function ColorDots({ colors }: { colors: string[] }) {
  const unique = [...new Set(colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)))];
  return (
    <span className="dots">
      {unique.map((c) => <Spool key={c} small hex={c} title={COLORS.find((k) => k.hex === c)?.name ?? c} />)}
    </span>
  );
}
