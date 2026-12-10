"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import { sanitizeDescription, stripHtml } from "@/lib/html";
import { updateLocalListing } from "@/lib/localMarket";
import { updateProduct } from "@/lib/products";
import {
  CATEGORIES,
  type Currency,
  type DeliveryFeePayer,
  type Product,
} from "@/types";

const SKU_RE = /^[A-Za-z0-9._/-]+$/;

function generateSkuCode(category: string): string {
  const prefix =
    category
      .replace(/[^A-Za-z]/g, "")
      .slice(0, 3)
      .toUpperCase() || "ART";
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `HND-${prefix}-${suffix}`;
}

export function EditProductModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: (updated: Product) => void;
}) {
  if (!product) return null;
  return (
    <EditProductModalInner
      key={product.id}
      product={product}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function EditProductModalInner({
  product,
  onClose,
  onSaved,
}: {
  product: Product;
  onClose: () => void;
  onSaved: (updated: Product) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [title, setTitle] = useState(product.title);
  const [sku, setSku] = useState(product.sku ?? "");
  const [description, setDescription] = useState(product.description ?? "");
  const [category, setCategory] = useState<string>(product.category || CATEGORIES[0]);
  const [region, setRegion] = useState(product.region ?? "");
  const [priceAmount, setPriceAmount] = useState(String(product.priceAmount));
  const [priceCurrency, setPriceCurrency] = useState<Currency>(product.priceCurrency);
  const [deliveryFee, setDeliveryFee] = useState(String(product.deliveryFee ?? 0));
  const [deliveryFeePayer, setDeliveryFeePayer] = useState<DeliveryFeePayer>(
    product.deliveryFeePayer ?? "artisan",
  );
  const [materials, setMaterials] = useState((product.materials ?? []).join(", "));
  const [quantityAvailable, setQuantityAvailable] = useState(String(product.quantityAvailable ?? 0));
  const [productionTimeDays, setProductionTimeDays] = useState(String(product.productionTimeDays || 7));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  const isRts = product.productType === "ready_to_ship";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(priceAmount);
    const parsedDelivery = Math.max(0, Number(deliveryFee) || 0);
    const parsedStock = Math.max(0, Math.round(Number(quantityAvailable) || 0));
    const parsedDays = Math.max(1, Math.min(365, Math.round(Number(productionTimeDays) || 7)));

    const cleanSku = sku.trim();
    if (cleanSku && (cleanSku.length > 64 || !SKU_RE.test(cleanSku))) {
      setError("SKU / barcode can only contain letters, numbers, '.', '-', '_', or '/' (max 64 characters).");
      return;
    }
    if (!title.trim()) {
      setError("Please enter a title for your craft.");
      return;
    }
    if (!stripHtml(description)) {
      setError("Please provide a description for your craft.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError("Please enter a valid price.");
      return;
    }

    const materialList = materials
      .split(/[\n,]+/)
      .map((m) => m.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 15);

    setSaving(true);
    try {
      const patch = {
        title: title.trim(),
        sku: cleanSku || null,
        description: sanitizeDescription(description),
        category,
        region: region.trim() || null,
        priceAmount: parsedPrice,
        priceCurrency,
        deliveryFee: parsedDelivery,
        deliveryFeePayer,
        materials: materialList,
        ...(isRts ? { quantityAvailable: parsedStock } : { productionTimeDays: parsedDays }),
      };
      const updated = product.id.startsWith("local-")
        ? updateLocalListing(product.id, patch)
        : await updateProduct(product.id, patch);
      if (!updated) {
        throw new Error("Could not find this listing to update.");
      }
      toast({ title: "Listing updated", description: updated.title });
      onSaved(updated);
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close editor"
        onClick={() => {
          if (!saving) onClose();
        }}
        className="fixed inset-0 bg-foreground/40 backdrop-blur-[1px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-product-heading"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-lifted sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="min-w-0">
            <h2 id="edit-product-heading" className="heading truncate text-xl text-foreground">
              Edit craft listing
            </h2>
            <p className="truncate text-xs text-muted">{product.title}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!saving) onClose();
            }}
            aria-label="Close"
            className="flex size-10 items-center justify-center rounded-lg text-secondary hover:bg-surface-muted hover:text-foreground"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div>
            <label className="field-label" htmlFor="edit-title">
              Title
            </label>
            <input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              className="field w-full"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="edit-category">
                Category
              </label>
              <select
                id="edit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="field w-full"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="edit-region">
                Region / town
              </label>
              <input
                id="edit-region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                maxLength={60}
                placeholder="e.g. Kigali, Huye, Musanze"
                className="field w-full"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="field-label mb-0" htmlFor="edit-sku">
                SKU / Barcode (optional)
              </label>
              <button
                type="button"
                onClick={() => setSku(generateSkuCode(category))}
                className="text-xs font-medium text-accent hover:underline"
              >
                Auto-generate SKU
              </button>
            </div>
            <input
              id="edit-sku"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              maxLength={64}
              placeholder="e.g. HND-POT-8841"
              className="field mt-1.5 w-full font-mono text-sm"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="edit-price">
              Price
            </label>
            <div className="flex gap-2.5">
              <input
                id="edit-price"
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                value={priceAmount}
                onChange={(e) => setPriceAmount(e.target.value)}
                className="field flex-1"
              />
              <div className="inline-flex shrink-0 rounded-lg border border-border bg-background p-1">
                {(["RWF", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPriceCurrency(c)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                      priceCurrency === c
                        ? "bg-accent text-white"
                        : "text-secondary hover:text-foreground",
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="edit-description">
              Description
            </label>
            <RichTextEditor
              id="edit-description"
              ariaLabel="Craft description"
              value={description}
              onChange={setDescription}
              placeholder="Tell buyers about the materials, story, size, and care..."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {isRts ? (
              <div>
                <label className="field-label" htmlFor="edit-stock">
                  In stock
                </label>
                <input
                  id="edit-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={quantityAvailable}
                  onChange={(e) => setQuantityAvailable(e.target.value)}
                  className="field w-full"
                />
              </div>
            ) : (
              <div>
                <label className="field-label" htmlFor="edit-days">
                  Days to craft
                </label>
                <input
                  id="edit-days"
                  type="number"
                  min="1"
                  max="365"
                  value={productionTimeDays}
                  onChange={(e) => setProductionTimeDays(e.target.value)}
                  className="field w-full"
                />
              </div>
            )}

            <div>
              <label className="field-label" htmlFor="edit-delivery-fee">
                Delivery fee ({priceCurrency})
              </label>
              <input
                id="edit-delivery-fee"
                type="number"
                min="0"
                step="any"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="field w-full"
              />
            </div>

            <div>
              <label className="field-label" htmlFor="edit-fee-payer">
                Delivery paid by
              </label>
              <select
                id="edit-fee-payer"
                value={deliveryFeePayer}
                onChange={(e) => setDeliveryFeePayer(e.target.value as DeliveryFeePayer)}
                className="field w-full"
              >
                <option value="artisan">Artisan (Free to buyer)</option>
                <option value="buyer">Buyer covers fee</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="edit-materials">
              Materials used
            </label>
            <input
              id="edit-materials"
              value={materials}
              onChange={(e) => setMaterials(e.target.value)}
              placeholder="e.g. sisal, sweet grass, natural dye"
              className="field w-full"
            />
          </div>

          {error && <p className="text-sm text-danger">{error}</p>}

          <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
