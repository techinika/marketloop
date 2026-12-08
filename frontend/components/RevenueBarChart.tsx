"use client";

import { formatPrice } from "@/lib/publicApi";
import type { TrendBucket } from "@/lib/reports";

export function RevenueBarChart({
  buckets,
  emptyLabel = "No sales recorded in this period.",
}: {
  buckets: TrendBucket[];
  emptyLabel?: string;
}) {
  const max = Math.max(...buckets.map((b) => b.gmvRwf), 0);

  if (buckets.length === 0 || max === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-border bg-background px-4 text-center text-sm text-muted">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="flex h-52 flex-col justify-between pt-2">
      <div
        className="grid flex-1 items-end gap-3 border-b border-border pb-2"
        style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}
      >
        {buckets.map((bucket) => {
          const pct = max > 0 ? Math.max(6, Math.round((bucket.gmvRwf / max) * 100)) : 0;
          return (
            <div key={bucket.label} className="group flex h-full flex-col items-center justify-end gap-1.5">
              <span className="tabular-nums-price text-[11px] font-medium text-secondary opacity-85 transition-opacity group-hover:text-foreground group-hover:opacity-100">
                {bucket.gmvRwf > 0 ? formatPrice(bucket.gmvRwf, "RWF") : "—"}
              </span>
              <div className="flex h-32 w-full max-w-14 items-end">
                <div
                  className="w-full rounded-t-md bg-accent transition-all duration-200 group-hover:bg-accent-strong"
                  style={{ height: bucket.gmvRwf > 0 ? `${pct}%` : "4px", opacity: bucket.gmvRwf > 0 ? 1 : 0.2 }}
                  title={`${bucket.label}: ${formatPrice(bucket.gmvRwf, "RWF")} (${bucket.orders} orders)`}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="mt-2 grid gap-3 text-center"
        style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}
      >
        {buckets.map((bucket) => (
          <div key={bucket.label} className="min-w-0">
            <p className="truncate text-xs font-medium text-foreground">{bucket.label}</p>
            <p className="tabular-nums-price text-[11px] text-muted">
              {bucket.orders} {bucket.orders === 1 ? "order" : "orders"}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
