export function BrandMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="24" height="24" rx="6" fill="#0F1D40" />
      <rect x="5.5" y="12.5" width="3" height="6" rx="1" fill="#FFFFFF" fillOpacity="0.72" />
      <rect x="10.5" y="9" width="3" height="9.5" rx="1" fill="#FFFFFF" />
      <rect x="15.5" y="5.5" width="3" height="13" rx="1" fill="#8B7AF4" />
    </svg>
  );
}
