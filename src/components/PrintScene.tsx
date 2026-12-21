/** Деталь печатается слой за слоем, сопло ходит над верхним слоем. */
export default function PrintScene() {
  const widths = [190, 180, 164, 144, 124, 112, 108, 116, 130, 140];
  return (
    <div className="scene" aria-hidden="true">
      <svg viewBox="0 0 360 300">
        <path className="wire" d="M20 60H90V150M340 90H290V190" />
        <path className="bed" d="M50 250H310L330 270H30Z" />
        {widths.map((w, i) => (
          <rect key={i} className="layer" x={180 - w / 2} y={237 - i * 13} width={w} height="10" rx="4" style={{ animationDelay: `${i * 0.45}s` }} />
        ))}
        <g className="lift">
          <g className="head">
            <path d="M160 70h40v26l-14 16h-12l-14-16z" />
            <circle cx="180" cy="116" r="3" />
          </g>
        </g>
      </svg>
      <span className="tag t1">Модель загружена</span>
      <span className="tag t2">Печатник рядом</span>
      <span className="tag t3">Оплата на месте</span>
    </div>
  );
}
