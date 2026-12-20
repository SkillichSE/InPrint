import { COLORS } from "@/lib/types";

/** Цветные кружки филамента. Цвета приходят из базы, поэтому проверяются перед вставкой в стиль. */
export default function ColorDots({ colors }: { colors: string[] }) {
  const unique = [...new Set(colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)))];
  return (
    <span className="dots">
      {unique.map((c) => <i key={c} className="dot" style={{ background: c }} title={COLORS.find((k) => k.hex === c)?.name ?? c} />)}
    </span>
  );
}
