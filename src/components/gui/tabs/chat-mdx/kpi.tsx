"use client";

export function Kpi({
  label,
  value,
  hint,
}: {
  label?: string;
  value?: string;
  hint?: string;
}) {
  return (
    <div className="my-2 inline-flex min-w-[120px] flex-col rounded-panel border bg-neutral-50 p-3 dark:bg-neutral-950">
      <span className="text-xs opacity-70">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {hint ? <span className="text-xs opacity-60">{hint}</span> : null}
    </div>
  );
}
