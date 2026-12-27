export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div aria-label={label} className="flex items-center gap-3 text-sm text-slate-600" role="status">
      <span className="h-5 w-5 rounded-full border-2 border-neem border-r-transparent" />
      {label}
    </div>
  );
}
