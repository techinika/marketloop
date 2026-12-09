"use client";

import { HandiLogo, SellerBrandMark } from "@/components/BrandMark";
import type { PlatformReport, ReportPeriod } from "@/lib/reports";
import { formatPrice } from "@/lib/publicApi";

function periodTitle(period: ReportPeriod): string {
  if (period === "7d") return "Last 7 Days";
  if (period === "30d") return "Last 30 Days";
  return "All-Time Platform History";
}

function formatShortDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AdminReportSheet({
  report,
  period,
}: {
  report: PlatformReport;
  period: ReportPeriod;
}) {
  const maxTrend = Math.max(1, ...report.trend.map((b) => b.gmvRwf));
  const generatedAt = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <article className="space-y-8 text-[#1C1917]">
      {/* Executive Masthead */}
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-[#1C1917]/15 pb-6">
        <div className="flex items-center gap-3.5">
          <HandiLogo size={48} />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C1622D]">
              Handi Executive Marketplace Report
            </p>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#1C1917]">
              Platform Performance &amp; Escrow Summary
            </h1>
            <p className="mt-0.5 text-xs text-[#78716C]">
              handi.studio · Prepared for Super Admin
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E7E0D5] bg-[#FBF8F3] px-4 py-2.5 text-left sm:text-right">
          <p className="text-xs font-semibold text-[#1C1917]">{periodTitle(period)}</p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">Generated {generatedAt}</p>
        </div>
      </header>

      {/* 4 KPI Strip */}
      <section className="print-avoid-break grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-xl border border-[#E7E0D5] bg-[#FBF8F3]/60 p-4">
          <p className="text-[11px] font-medium text-[#78716C]">Platform GMV</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-[#1C1917]">
            {formatPrice(report.totalGmvRwf, "RWF")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            {report.totalOrders} orders · {report.totalUnits} crafts
          </p>
        </div>

        <div className="rounded-xl border border-[#C1622D]/30 bg-[#FBF8F3] p-4">
          <p className="text-[11px] font-medium text-[#9A491E]">Platform Commission (5%)</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-[#9A491E]">
            {formatPrice(report.platformFeesRwf, "RWF")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">Marketplace revenue</p>
        </div>

        <div className="rounded-xl border border-[#E7E0D5] bg-white p-4">
          <p className="text-[11px] font-medium text-[#78716C]">Escrow Held</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-[#1C1917]">
            {formatPrice(report.escrowHeldRwf, "RWF")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            Released: {formatPrice(report.releasedRwf, "RWF")}
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E0D5] bg-white p-4">
          <p className="text-[11px] font-medium text-[#78716C]">Studios &amp; Catalog</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-[#1C1917]">
            {report.activeListingsCount} crafts
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            {report.totalArtisansCount} studios · {report.fulfillmentRatePct}% fulfilled
          </p>
        </div>
      </section>

      {/* Pure HTML/CSS Trend + Category Share */}
      <section className="print-avoid-break grid gap-5 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E7E0D5] p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            GMV Volume Trend
          </h2>
          <div className="mt-4 flex h-36 items-end gap-3">
            {report.trend.map((b) => {
              const pct = b.gmvRwf > 0 ? Math.max(8, Math.round((b.gmvRwf / maxTrend) * 100)) : 4;
              return (
                <div key={b.label} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="tabular-nums-price text-[10px] text-[#78716C]">
                    {b.gmvRwf > 0 ? formatPrice(b.gmvRwf, "RWF") : "0"}
                  </span>
                  <div className="flex h-24 w-full items-end rounded-md bg-[#FBF8F3] p-1">
                    <div
                      className="w-full rounded bg-[#C1622D]"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-[#57534E]">{b.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#E7E0D5] p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            Category Share
          </h2>
          {report.categories.length === 0 ? (
            <p className="mt-6 text-xs text-[#78716C]">No category volume in this window.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {report.categories.map((c) => (
                <li key={c.category}>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#1C1917]">{c.category}</span>
                    <span className="tabular-nums-price text-[#57534E]">
                      {formatPrice(c.gmvRwf, "RWF")} ({c.sharePct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#FBF8F3]">
                    <div
                      className="h-full rounded-full bg-[#C1622D]"
                      style={{ width: `${Math.max(4, c.sharePct)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Artisan Studio Leaderboard */}
      <section className="print-avoid-break overflow-hidden rounded-xl border border-[#E7E0D5]">
        <div className="border-b border-[#E7E0D5] bg-[#FBF8F3] px-5 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            Artisan Studio Leaderboard
          </h2>
        </div>
        {report.artisans.length === 0 ? (
          <p className="p-6 text-center text-xs text-[#78716C]">
            No studio activity recorded in this window.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E0D5] bg-white text-[11px] font-semibold text-[#78716C]">
              <tr>
                <th className="px-4 py-2.5">Studio &amp; Maker</th>
                <th className="px-3 py-2.5 text-right">Crafts</th>
                <th className="px-3 py-2.5 text-right">Orders</th>
                <th className="px-3 py-2.5 text-right">Gross GMV</th>
                <th className="px-3 py-2.5 text-right">Fee (5%)</th>
                <th className="px-4 py-2.5 text-right">Net Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0D5]">
              {report.artisans.map((a) => (
                <tr key={a.uid}>
                  <td className="px-4 py-2.5">
                    <SellerBrandMark
                      storeName={a.storeName}
                      artisanName={a.name}
                      logoUrl={a.photoUrl}
                      region={a.region}
                      size="sm"
                    />
                  </td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#57534E]">
                    {a.activeListings}
                  </td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#57534E]">
                    {a.ordersCount}
                  </td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#57534E]">
                    {formatPrice(a.grossRwf, "RWF")}
                  </td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#78716C]">
                    {formatPrice(a.feeRwf, "RWF")}
                  </td>
                  <td className="tabular-nums-price px-4 py-2.5 text-right font-semibold text-[#1C1917]">
                    {formatPrice(a.netRwf, "RWF")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Platform Escrow Ledger */}
      <section className="print-avoid-break overflow-hidden rounded-xl border border-[#E7E0D5]">
        <div className="border-b border-[#E7E0D5] bg-[#FBF8F3] px-5 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            Platform Escrow Ledger
          </h2>
        </div>
        {report.orders.length === 0 ? (
          <p className="p-6 text-center text-xs text-[#78716C]">
            No orders in this reporting period.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E0D5] bg-white text-[11px] font-semibold text-[#78716C]">
              <tr>
                <th className="px-4 py-2.5">Order</th>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Craft</th>
                <th className="px-3 py-2.5">Studio</th>
                <th className="px-3 py-2.5">Buyer</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-right">Escrow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0D5]">
              {report.orders.map((o) => (
                <tr key={`${o.id}-${o.productId}`}>
                  <td className="px-4 py-2.5 font-mono text-[#57534E]">{o.id.slice(0, 10)}</td>
                  <td className="px-3 py-2.5 text-[#78716C]">{formatShortDate(o.createdAt)}</td>
                  <td className="px-3 py-2.5 font-medium text-[#1C1917]">{o.productTitle}</td>
                  <td className="px-3 py-2.5 text-[#57534E]">{o.storeName}</td>
                  <td className="px-3 py-2.5 text-[#57534E]">{o.buyerName}</td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right font-semibold text-[#1C1917]">
                    {formatPrice(o.amount, o.currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right capitalize text-[#57534E]">
                    {o.escrowStatus.replaceAll("_", " ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <footer className="print-avoid-break flex items-center justify-between border-t border-[#E7E0D5] pt-4 text-xs text-[#78716C]">
        <div className="flex items-center gap-2">
          <HandiLogo size={20} />
          <span>Handi Executive Platform Statement · Confidential</span>
        </div>
        <span className="font-mono text-[11px]">handi.studio</span>
      </footer>
    </article>
  );
}
