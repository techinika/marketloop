"use client";

import { HandiLogo, SellerBrandMark } from "@/components/BrandMark";
import type { InvoiceData } from "@/lib/invoices";
import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { cn } from "@/lib/cn";

function formatDocDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatEscrowBadge(status: string): { label: string; cls: string } {
  if (status === "released") {
    return {
      label: "Paid · Escrow Released",
      cls: "border-emerald-300 bg-emerald-50 text-emerald-800",
    };
  }
  if (status === "refund_requested") {
    return {
      label: "Refund Under Review",
      cls: "border-amber-300 bg-amber-50 text-amber-900",
    };
  }
  if (status === "refunded") {
    return {
      label: "Refunded",
      cls: "border-stone-300 bg-stone-100 text-stone-700",
    };
  }
  if (status === "pending_payment") {
    return {
      label: "Awaiting Payment",
      cls: "border-amber-300 bg-amber-50 text-amber-900",
    };
  }
  if (status === "failed") {
    return {
      label: "Payment Failed",
      cls: "border-rose-300 bg-rose-50 text-rose-800",
    };
  }
  return {
    label: "Paid · Escrow Protected",
    cls: "border-[#C1622D]/30 bg-[#FBF8F3] text-[#9A491E]",
  };
}

export function InvoiceSheet({ invoice }: { invoice: InvoiceData }) {
  const statusMeta = formatEscrowBadge(invoice.escrowStatus);
  const showStudioBreakdown =
    invoice.audience === "seller" || invoice.audience === "admin";

  return (
    <article className="space-y-8 text-[#1C1917]">
      {/* Masthead: Handi Brand Identity + Document Metadata */}
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-[#1C1917]/15 pb-6">
        <div className="flex items-center gap-3.5">
          <HandiLogo size={48} />
          <div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-serif text-2xl font-semibold tracking-tight text-[#1C1917]">
                Handi
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C1622D]">
                Official Escrow Invoice
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#78716C]">
              Handcrafted African Artistry Marketplace · handi.studio
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <p className="font-mono text-sm font-semibold text-[#1C1917]">
            {invoice.invoiceNumber}
          </p>
          <p className="mt-0.5 text-xs text-[#78716C]">
            Issued {formatDocDate(invoice.issuedAt)} · Order #{invoice.orderId.slice(0, 12)}
          </p>
          <span
            className={cn(
              "mt-2 inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide",
              statusMeta.cls,
            )}
          >
            {statusMeta.label}
          </span>
        </div>
      </header>

      {/* Dual Party Block: Seller Brand/Logo/Name + Buyer Details */}
      <section className="print-avoid-break grid gap-5 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E7E0D5] bg-[#FBF8F3]/70 p-4 sm:p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
            Artisan Studio &amp; Seller
          </p>
          <SellerBrandMark
            storeName={invoice.seller.storeName}
            artisanName={invoice.seller.artisanName}
            logoUrl={invoice.seller.logoUrl}
            region={invoice.seller.region}
            size="lg"
            className="mt-3"
          />
        </div>

        <div className="rounded-xl border border-[#E7E0D5] bg-white p-4 sm:p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
            Billed &amp; Delivered To
          </p>
          <div className="mt-3 space-y-1 text-sm">
            <p className="font-semibold text-[#1C1917]">{invoice.buyer.name}</p>
            {invoice.buyer.contact && (
              <p className="text-xs text-[#57534E]">{invoice.buyer.contact}</p>
            )}
            {invoice.buyer.address && (
              <p className="text-xs text-[#57534E]">{invoice.buyer.address}</p>
            )}
            {invoice.buyer.deliveryInstructions && (
              <div className="mt-2 rounded-lg border border-[#E7E0D5] bg-[#FBF8F3]/70 px-2.5 py-2 text-xs text-[#57534E]">
                <span className="font-semibold text-[#1C1917]">Delivery instructions: </span>
                <span className="whitespace-pre-line">{invoice.buyer.deliveryInstructions}</span>
              </div>
            )}
            <p className="pt-1.5 text-[11px] text-[#78716C]">
              Payment: <span className="font-medium text-[#1C1917]">{invoice.paymentMethodLabel}</span>
            </p>
          </div>
        </div>
      </section>

      {/* Line Items Table */}
      <section className="print-avoid-break overflow-hidden rounded-xl border border-[#E7E0D5]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E7E0D5] bg-[#FBF8F3] text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
            <tr>
              <th className="px-4 py-3 sm:px-5">Craft &amp; Specification</th>
              <th className="px-3 py-3 text-right">Qty</th>
              <th className="px-3 py-3 text-right">Unit Price</th>
              <th className="px-4 py-3 text-right sm:px-5">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E0D5]">
            {invoice.items.map((item, idx) => {
              const thumb = item.image ? mediaUrl(item.image) : null;
              return (
                <tr key={`${item.productId}-${idx}`} className="bg-white">
                  <td className="px-4 py-4 sm:px-5">
                    <div className="flex items-center gap-3.5">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb}
                          alt={item.title}
                          className="size-12 shrink-0 rounded-lg border border-[#E7E0D5] object-cover"
                        />
                      ) : (
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-[#E7E0D5] bg-[#FBF8F3] text-[10px] font-medium text-[#78716C]">
                          Craft
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1C1917]">{item.title}</p>
                        <p className="text-[11px] text-[#78716C]">
                          By {invoice.seller.storeName}
                          {item.sku ? (
                            <>
                              {" · "}
                              <span className="font-mono text-[#57534E]">SKU {item.sku}</span>
                            </>
                          ) : null}
                        </p>
                        {item.note && (
                          <p className="mt-1 text-xs italic text-[#57534E]">
                            Note: {item.note}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="tabular-nums-price px-3 py-4 text-right text-[#57534E]">
                    {item.quantity}
                  </td>
                  <td className="tabular-nums-price px-3 py-4 text-right text-[#57534E]">
                    {formatPrice(item.unitPrice, item.currency)}
                  </td>
                  <td className="tabular-nums-price px-4 py-4 text-right font-semibold text-[#1C1917] sm:px-5">
                    {formatPrice(item.lineTotal, item.currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Financial Totals */}
      <section className="print-avoid-break flex flex-col items-end">
        <div className="w-full max-w-sm space-y-2.5 rounded-xl border border-[#E7E0D5] bg-[#FBF8F3]/60 p-5 text-sm">
          <div className="flex justify-between text-[#57534E]">
            <span>Craft subtotal</span>
            <span className="tabular-nums-price font-medium text-[#1C1917]">
              {formatPrice(invoice.subtotal, invoice.currency)}
            </span>
          </div>
          <div className="flex justify-between text-[#57534E]">
            <span>Delivery &amp; packaging</span>
            <span className="tabular-nums-price font-medium text-[#1C1917]">
              {invoice.deliveryFee > 0
                ? formatPrice(invoice.deliveryFee, invoice.currency)
                : "Included / Free"}
            </span>
          </div>

          {invoice.paymentPlan === "deposit" &&
            invoice.depositAmount !== undefined &&
            invoice.finalAmount !== undefined && (
              <div className="space-y-1.5 border-t border-dashed border-[#D6CDC0] pt-2.5 text-xs text-[#57534E]">
                <div className="flex justify-between">
                  <span>50% Commission deposit</span>
                  <span className="tabular-nums-price font-medium text-[#1C1917]">
                    {formatPrice(invoice.depositAmount, invoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>
                    {invoice.finalPaid ? "50% Completion balance (Paid)" : "50% Balance due on completion"}
                  </span>
                  <span className="tabular-nums-price font-medium text-[#1C1917]">
                    {formatPrice(invoice.finalAmount, invoice.currency)}
                  </span>
                </div>
              </div>
            )}

          <div className="flex justify-between border-t border-[#1C1917]/15 pt-3 text-base font-semibold text-[#1C1917]">
            <span>Total Paid</span>
            <span className="tabular-nums-price">
              {formatPrice(invoice.totalPaid, invoice.currency)}
            </span>
          </div>

          {showStudioBreakdown &&
            invoice.platformFee !== undefined &&
            invoice.sellerNet !== undefined && (
              <div className="space-y-1.5 border-t border-[#E7E0D5] pt-3 text-xs">
                <div className="flex justify-between text-[#78716C]">
                  <span>Handi escrow fee (5%)</span>
                  <span className="tabular-nums-price">
                    −{formatPrice(invoice.platformFee, invoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-[#9A491E]">
                  <span>Net studio payout</span>
                  <span className="tabular-nums-price">
                    {formatPrice(invoice.sellerNet, invoice.currency)}
                  </span>
                </div>
              </div>
            )}
        </div>
      </section>

      {/* Editorial Footer Seal */}
      <footer className="print-avoid-break flex flex-wrap items-center justify-between gap-4 border-t border-[#E7E0D5] pt-5 text-xs text-[#78716C]">
        <div className="flex items-center gap-2.5">
          <HandiLogo size={22} />
          <p>
            Protected by <span className="font-semibold text-[#1C1917]">Handi Escrow</span> · Funds release to{" "}
            <span className="font-medium text-[#1C1917]">{invoice.seller.storeName}</span> upon confirmed delivery.
          </p>
        </div>
        <p className="font-mono text-[11px]">handi.studio</p>
      </footer>
    </article>
  );
}
