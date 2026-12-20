/** Знак сервиса: сопло над слоями печатаемой детали. */
export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 2.5h5l-1.4 4h-2.2z" fill="currentColor" />
      <rect x="7" y="9.5" width="10" height="3" rx="1" />
      <rect x="5" y="14" width="14" height="3" rx="1" />
      <rect x="3" y="18.5" width="18" height="3" rx="1" />
    </svg>
  );
}

/** Схематичный 3D-принтер: рама, портал с соплом, стол и деталь на нём. */
export function PrinterGlyph({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="5" width="36" height="38" rx="3" />
      <path d="M6 14h36" />
      <path d="M20 14v6l4 4 4-4v-6" />
      <path d="M10 38h28" />
      <rect x="19" y="31" width="10" height="7" rx="1" />
    </svg>
  );
}
