export function TesseraMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M16 3.5 27.5 10v12L16 28.5 4.5 22V10L16 3.5Z"
        className="fill-brand/15 stroke-brand"
        strokeWidth="1.5"
      />
      <path
        d="M16 8.2 22.8 12v8L16 23.8 9.2 20v-8L16 8.2Z"
        className="fill-primary/20 stroke-primary"
        strokeWidth="1.25"
      />
      <path d="M16 12.5 19.2 14.4v3.2L16 19.5 12.8 17.6v-3.2L16 12.5Z" className="fill-brand" />
    </svg>
  );
}
