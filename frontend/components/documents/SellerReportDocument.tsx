"use client";

import { HandiLogo, SellerBrandMark } from "@/components/BrandMark";
import type { SellerReport, ReportPeriod } from "@/lib/reports";
import { formatPrice } from "@/lib/publicApi";

function periodTitle(period: ReportPeriod): string {
  if (period === "7d") return "Last 7 Days";
  if (period === "30d") return "Last 30 Days";
  return "All-Time Studio History";
}

function formatShortDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function SellerReportSheet({
  report,
  period,
  sellerBrand,
}: {
  report: SellerReport;
  period: ReportPeriod;
  sellerBrand: {
    storeName: string;
    artisanName: string;
    logoUrl?: string | null;
    region?: string | null;
  };
}) {
  const maxTrend = Math.max(1, ...report.trend.map((b) => b.gmvRwf));
  const generatedAt = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <article className="space-y-8 text-[#1C1917]">
      {/* Masthead */}
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-[#1C1917]/15 pb-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <HandiLogo size={42} />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C1622D]">
                Handi Studio Statement
              </p>
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#1C1917]">
                Earnings &amp; Sales Report
              </h1>
            </div>
          </div>
          <p className="text-xs text-[#78716C]">
            Period: <span className="font-medium text-[#1C1917]">{periodTitle(period)}</span> · Generated{" "}
            {generatedAt}
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E0D5] bg-[#FBF8F3]/80 px-4 py-3">
          <SellerBrandMark
            storeName={sellerBrand.storeName}
            artisanName={sellerBrand.artisanName}
            logoUrl={sellerBrand.logoUrl}
            region={sellerBrand.region}
            size="md"
          />
        </div>
      </header>

      {/* 4 KPI Summary Cards */}
      <section className="print-avoid-break grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-xl border border-[#E7E0D5] bg-[#FBF8F3]/60 p-4">
          <p className="text-[11px] font-medium text-[#78716C]">Gross Sales</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-[#1C1917]">
            {formatPrice(report.grossSalesRwf, "RWF")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            {report.ordersCount} orders · {report.unitsSold} pieces
            {report.grossSalesUsd > 0 ? ` · incl. ${formatPrice(report.grossSalesUsd, "USD")}` : ""}
          </p>
        </div>

        <div className="rounded-xl border border-[#C1622D]/30 bg-[#FBF8F3] p-4">
          <p className="text-[11px] font-medium text-[#9A491E]">Net Studio Earnings</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-[#9A491E]">
            {formatPrice(report.netEarningsRwf, "RWF")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            After 5% fee ({formatPrice(report.platformFeesRwf, "RWF")})
            {report.netEarningsUsd > 0 ? ` · ${formatPrice(report.netEarningsUsd, "USD")} USD` : ""}
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E0D5] bg-white p-4">
          <p className="text-[11px] font-medium text-[#78716C]">Released Payouts</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-emerald-700">
            {formatPrice(report.releasedEarningsRwf, "RWF")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            Settled to wallet
            {report.releasedEarningsUsd > 0 ? ` · ${formatPrice(report.releasedEarningsUsd, "USD")}` : ""}
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E0D5] bg-white p-4">
          <p className="text-[11px] font-medium text-[#78716C]">Held in Escrow</p>
          <p className="tabular-nums-price mt-1.5 text-lg font-semibold text-[#1C1917]">
            {formatPrice(report.escrowPendingRwf, "RWF")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            Avg order {formatPrice(report.avgOrderRwf, "RWF")}
            {report.escrowPendingUsd > 0 ? ` · ${formatPrice(report.escrowPendingUsd, "USD")}` : ""}
          </p>
        </div>
      </section>

      {/* Pure HTML/CSS Visual Trend + Category Share */}
      <section className="print-avoid-break grid gap-5 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E7E0D5] p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            Volume Trend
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
            Sales by Craft Category
          </h2>
          {report.categories.length === 0 ? (
            <p className="mt-6 text-xs text-[#78716C]">No category sales in this period.</p>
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

      {/* Order Ledger */}
      <section className="print-avoid-break overflow-hidden rounded-xl border border-[#E7E0D5]">
        <div className="border-b border-[#E7E0D5] bg-[#FBF8F3] px-5 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            Sales &amp; Payout Ledger
          </h2>
        </div>
        {report.orders.length === 0 ? (
          <p className="p-6 text-center text-xs text-[#78716C]">
            No orders recorded in this reporting window.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E0D5] bg-white text-[11px] font-semibold text-[#78716C]">
              <tr>
                <th className="px-4 py-2.5">Order</th>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Craft</th>
                <th className="px-3 py-2.5">Buyer</th>
                <th className="px-3 py-2.5 text-right">Gross</th>
                <th className="px-3 py-2.5 text-right">Fee (5%)</th>
                <th className="px-4 py-2.5 text-right">Net Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0D5]">
              {report.orders.map((o) => (
                <tr key={`${o.id}-${o.productId}`}>
                  <td className="px-4 py-2.5 font-mono text-[#57534E]">{o.id.slice(0, 10)}</td>
                  <td className="px-3 py-2.5 text-[#78716C]">{formatShortDate(o.createdAt)}</td>
                  <td className="px-3 py-2.5 font-medium text-[#1C1917]">{o.productTitle}</td>
                  <td className="px-3 py-2.5 text-[#57534E]">{o.buyerName}</td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#57534E]">
                    {formatPrice(o.amount, o.currency)}
                  </td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#78716C]">
                    {formatPrice(o.platformFee, o.currency)}
                  </td>
                  <td className="tabular-nums-price px-4 py-2.5 text-right font-semibold text-[#1C1917]">
                    {formatPrice(o.sellerNet, o.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Product Performance */}
      {report.products.length > 0 && (
        <section className="print-avoid-break overflow-hidden rounded-xl border border-[#E7E0D5]">
          <div className="border-b border-[#E7E0D5] bg-[#FBF8F3] px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
              Catalog Performance
            </h2>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E0D5] bg-white text-[11px] font-semibold text-[#78716C]">
              <tr>
                <th className="px-4 py-2.5">Craft</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5 text-right">Listed Price</th>
                <th className="px-3 py-2.5 text-right">Units Sold</th>
                <th className="px-4 py-2.5 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0D5]">
              {report.products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-medium text-[#1C1917]">{p.title}</td>
                  <td className="px-3 py-2.5 text-[#57534E]">{p.category}</td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#57534E]">
                    {formatPrice(p.priceAmount, p.priceCurrency)}
                  </td>
                  <td className="tabular-nums-price px-3 py-2.5 text-right text-[#57534E]">
                    {p.unitsSold}
                  </td>
                  <td className="tabular-nums-price px-4 py-2.5 text-right font-semibold text-[#1C1917]">
                    {formatPrice(p.revenueRwf, "RWF")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <footer className="print-avoid-break flex items-center justify-between border-t border-[#E7E0D5] pt-4 text-xs text-[#78716C]">
        <div className="flex items-center gap-2">
          <HandiLogo size={20} />
          <span>Prepared by Handi Marketplace · Official Studio Statement</span>
        </div>
        <span className="font-mono text-[11px]">handi.studio</span>
      </footer>
    </article>
  );
}
