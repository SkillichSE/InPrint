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
