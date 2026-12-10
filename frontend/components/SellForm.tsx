"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { useSession } from "@/components/SessionContext";
import {
  fileToDataUrl,
  getLocalStorefrontProfile,
  saveLocalListing,
} from "@/lib/localMarket";
import { createProduct } from "@/lib/products";
import { prepareImageFile, presignUploads, uploadToPresignedUrl } from "@/lib/upload";
import { CATEGORIES, type Currency, type DeliveryFeePayer, type Product, type ProductType } from "@/types";
import { cn } from "@/lib/cn";
import { sanitizeDescription, stripHtml } from "@/lib/html";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { SafeImage } from "@/components/ui/SafeImage";
import { useToast } from "@/components/ui/Toast";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 4;
const IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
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

interface SelectedPhoto {
  id: string;
  previewUrl: string;
  file?: File;
  presetPath?: string;
}

export function SellForm() {
  const router = useRouter();
  const { toast } = useToast();
  const { user, firebaseUser } = useSession();
  const userUid = firebaseUser?.uid ?? null;

  const [title, setTitle] = useState("");
  const [sku, setSku] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [priceAmount, setPriceAmount] = useState("");
  const [priceCurrency, setPriceCurrency] = useState<Currency>("RWF");
  const [region, setRegion] = useState("Kigali");

  const [listingType, setListingType] = useState<ProductType>("ready_to_ship");
  const [quantityAvailable, setQuantityAvailable] = useState("3");
  const [productionTimeDays, setProductionTimeDays] = useState("7");
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [deliveryFeePayer, setDeliveryFeePayer] = useState<DeliveryFeePayer>("artisan");

  const [materials, setMaterials] = useState("");
  const [isBiddingEnabled, setIsBiddingEnabled] = useState(false);

  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Product | null>(null);
  const [copied, setCopied] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);

  const addImageFiles = async (fileList: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(fileList).filter((file) => IMAGE_MIME.has(file.type));
    if (incoming.length === 0) {
      setError("Please upload JPG, PNG, or WEBP photos.");
      return;
    }
    const prepared = (await Promise.all(incoming.map((file) => prepareImageFile(file)))).filter(
      (file) => file.size <= MAX_IMAGE_BYTES,
    );
    if (prepared.length === 0) return;

    const added: SelectedPhoto[] = await Promise.all(
      prepared.slice(0, Math.max(0, MAX_IMAGES - photos.length)).map(async (file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: await fileToDataUrl(file),
      })),
    );
    setPhotos((prev) => [...prev, ...added].slice(0, MAX_IMAGES));
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const price = Number(priceAmount);
    const isRts = listingType === "ready_to_ship";
    const stock = Math.max(1, Math.round(Number(quantityAvailable) || 1));
    const days = Math.max(1, Math.min(365, Math.round(Number(productionTimeDays) || 7)));

    const cleanSku = sku.trim();
    if (cleanSku && (cleanSku.length > 64 || !SKU_RE.test(cleanSku))) {
      return setError("SKU / barcode can only contain letters, numbers, '.', '-', '_', or '/' (max 64 characters).");
    }
    if (!title.trim()) return setError("Please give your piece a title.");
    if (!stripHtml(description)) return setError("Please add a short description.");
    if (!Number.isFinite(price) || price <= 0) return setError("Please enter a valid price.");
    if (photos.length === 0) return setError("Add at least one photo of your craft.");

    const htmlDescription = sanitizeDescription(description);
    const materialList = materials
      .split(/[\n,]+/)
      .map((m) => m.trim())
      .filter(Boolean)
      .slice(0, 12);

    const localProfile = getLocalStorefrontProfile();
    const creatorName = user?.name?.trim() || localProfile?.artisanName?.trim() || "Artisan Studio";
    const creatorStoreName = localProfile?.storeName?.trim() || creatorName;

    setSubmitting(true);
    try {
      // Signed-in artisans always publish directly to the live catalog API.
      if (userUid) {
        const filesToUpload = photos.filter((p) => p.file).map((p) => p.file!);
        const uploads = filesToUpload.length > 0 ? await presignUploads(filesToUpload) : [];
        if (uploads.length > 0) {
          await Promise.all(uploads.map((u, i) => uploadToPresignedUrl(u, filesToUpload[i]!)));
        }
        let uploadIdx = 0;
        const imageKeys = photos.map((p) => {
          if (p.file) {
            const key = uploads[uploadIdx++]?.key;
            if (!key) throw new Error("Failed to upload photo");
            return key;
          }
          if (p.presetPath) return p.presetPath;
          throw new Error("Please upload a valid image file.");
        });

        const product = await createProduct({
          title: title.trim(),
          sku: cleanSku || null,
          description: htmlDescription,
          category,
          priceAmount: price,
          priceCurrency,
          isNegotiable: false,
          isBiddingEnabled,
          conditionNote: "",
          images: imageKeys,
          videoUrl: null,
          deliveryFee: Number(deliveryFee) || 0,
          deliveryFeePayer,
          productType: listingType,
          tags: [],
          materials: materialList,
          region: region.trim() || null,
          quantityAvailable: isRts ? stock : 0,
          productionTimeDays: isRts ? 0 : days,
          isCustomizable: !isRts,
          customizationOptions: [],
          allowsReferenceUpload: false,
        });
        setCreated({
          ...product,
          artisanName: product.artisanName ?? creatorName,
          artisanStoreName: product.artisanStoreName ?? creatorStoreName,
        });
        router.refresh();
        toast({ title: "Craft published", description: `${product.title} is now live.` });
        return;
      }

      const fallbackReason: string | null = null;
      const now = new Date().toISOString();
      const titleTokens = title
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .map((w) => w.replace(/[^a-z0-9]/g, ""))
        .filter((w) => w.length >= 2);
      if (cleanSku) {
        titleTokens.push(cleanSku.toLowerCase());
      }

      const localProduct: Product = {
        id: `local-${Date.now().toString(36)}`,
        artisanId: user?.uid ?? "local-studio",
        artisanName: creatorName,
        artisanStoreName: creatorStoreName,
        title: title.trim(),
        sku: cleanSku || null,
        description: htmlDescription,
        category,
        titleKeywords: Array.from(new Set(titleTokens)),
        priceAmount: price,
        priceCurrency,
        isNegotiable: false,
        isBiddingEnabled,
        conditionNote: "",
        images: photos.map((p) => p.presetPath ?? p.previewUrl),
        videoUrl: null,
        deliveryFee: Number(deliveryFee) || 0,
        deliveryFeePayer,
        productType: listingType,
        tags: [],
        materials: materialList,
        region: region.trim() || null,
        acceptingOrders: !isRts,
        maxConcurrentOrders: isRts ? null : 5,
        currentOpenOrders: 0,
        manuallyPaused: false,
        quantityAvailable: isRts ? stock : 0,
        productionTimeDays: isRts ? 0 : days,
        isCustomizable: !isRts,
        customizationOptions: [],
        allowsReferenceUpload: false,
        status: "active",
        reservedBy: null,
        reservedUntil: null,
        createdAt: now,
        updatedAt: now,
      };

      saveLocalListing(localProduct);
      setCreated(localProduct);
      router.refresh();
      toast({
        title: fallbackReason ? "Published to studio preview" : "Craft published",
        description: fallbackReason
          ? `${localProduct.title} is visible in your browser (${fallbackReason}).`
          : `${localProduct.title} is live in the marketplace.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish listing. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (created) {
    return (
      <div className="flex justify-center py-8">
        <div className="card w-full max-w-lg p-8 text-center">
          <p className="eyebrow text-accent-strong">Published</p>
          <h2 className="heading mt-2 text-2xl text-foreground">
            Your craft is live
          </h2>
          <p className="mt-2 text-base text-secondary">
            {created.title} ·{" "}
            <span className="tabular-nums-price font-semibold text-foreground">
              {formatPrice(created.priceAmount, created.priceCurrency)}
            </span>
          </p>
          {created.sku && (
            <p className="mt-1.5 font-mono text-xs text-muted">SKU {created.sku}</p>
          )}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href={`/product/${created.id}`} className="btn btn-primary">
              View listing
            </Link>
            <Link href="/explore" className="btn btn-secondary">
              View on Discover
            </Link>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${window.location.origin}/product/${created.id}`);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  setError("Could not copy the link.");
                }
              }}
              className="btn btn-secondary"
            >
              {copied ? "Copied link" : "Share link"}
            </button>
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-6 text-sm">
            <Link href={`/artisan/${created.artisanId}`} className="font-medium text-accent hover:underline">
              Public portfolio
            </Link>
            <Link href="/sell/my-listings" className="font-medium text-accent hover:underline">
              My listings
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreated(null);
                setTitle("");
                setSku("");
                setDescription("");
                setPriceAmount("");
                setPhotos([]);
              }}
              className="font-medium text-accent hover:underline"
            >
              Add another craft
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isRts = listingType === "ready_to_ship";

  return (
    <div className="max-w-4xl">
      <div className="border-b border-border pb-5">
        <h1 className="heading text-2xl text-foreground sm:text-3xl">
          Sell your craft
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Add clear photos, set your price, and publish directly to buyers.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        {/* Step 1: Photos */}
        <section className="card p-6">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">1. Photos</h2>
              <p className="mt-0.5 text-xs text-muted">
                Add up to {MAX_IMAGES} photos. The first photo becomes the cover.
              </p>
            </div>
            <span className="tabular-nums-price text-xs text-muted">
              {photos.length}/{MAX_IMAGES}
            </span>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void addImageFiles(e.dataTransfer.files);
            }}
            onClick={() => imageInputRef.current?.click()}
            className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background px-4 py-8 text-center transition-colors hover:border-accent hover:bg-accent-soft"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-6 text-muted" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="m17 8-5-5-5 5" />
              <path d="M12 3v12" />
            </svg>
            <span className="mt-2 text-sm font-medium text-foreground">
              Drop photos here or click to upload
            </span>
            <span className="mt-0.5 text-xs text-muted">JPG, PNG, or WEBP</span>
          </div>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) void addImageFiles(e.target.files);
              e.target.value = "";
            }}
          />

          {photos.length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((photo, index) => (
                <li key={photo.id} className="group relative overflow-hidden rounded-xl border border-border bg-surface-muted">
                  <SafeImage
                    src={mediaUrl(photo.previewUrl)}
                    alt={`Craft photo ${index + 1}`}
                    width={320}
                    height={240}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => removePhoto(photo.id)}
                    className="absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-md bg-surface/90 text-xs font-medium text-foreground shadow-soft hover:text-danger"
                  >
                    ✕
                  </button>
                  {index === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 rounded-md bg-surface/90 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-foreground">
                      Cover
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Step 2: Craft details */}
        <section className="card p-6">
          <h2 className="text-base font-semibold text-foreground">2. Craft details</h2>
          <div className="mt-4 space-y-4">
            <div>
              <label className="field-label" htmlFor="sell-title">
                Title
              </label>
              <input
                id="sell-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="e.g. Hand-woven Agaseke Peace Basket"
                className="field w-full"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="field-label" htmlFor="sell-category">
                  Category
                </label>
                <select
                  id="sell-category"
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
                <label className="field-label" htmlFor="sell-region">
                  Region / town
                </label>
                <input
                  id="sell-region"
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
                <label className="field-label mb-0" htmlFor="sell-sku">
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
                id="sell-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                maxLength={64}
                placeholder="e.g. HND-BSK-1042 or EAN/UPC barcode"
                className="field mt-1.5 w-full font-mono text-sm"
              />
              <p className="mt-1 text-xs text-muted">
                Printed on invoices and searchable in your inventory &amp; marketplace.
              </p>
            </div>

            <div>
              <label className="field-label" htmlFor="sell-price">
                Price
              </label>
              <div className="flex gap-2.5">
                <input
                  id="sell-price"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  value={priceAmount}
                  onChange={(e) => setPriceAmount(e.target.value)}
                  placeholder="e.g. 25000"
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
              <label className="field-label" htmlFor="sell-description">
                Description
              </label>
              <RichTextEditor
                id="sell-description"
                ariaLabel="Craft description"
                value={description}
                onChange={setDescription}
                placeholder="Tell buyers about the materials, story, size, and care..."
              />
            </div>
          </div>
        </section>

        {/* Step 3: Availability & Delivery */}
        <section className="card p-6">
          <h2 className="text-base font-semibold text-foreground">3. Availability & delivery</h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  value: "ready_to_ship" as const,
                  title: "Ready to ship",
                  copy: "Finished and ready to send right away.",
                },
                {
                  value: "made_to_order" as const,
                  title: "Made to order",
                  copy: "Handcrafted fresh after a buyer orders.",
                },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setListingType(option.value)}
                className={cn(
                  "rounded-xl border p-4 text-left transition-colors",
                  listingType === option.value
                    ? "border-accent bg-accent-soft"
                    : "border-border bg-background hover:border-foreground/30",
                )}
              >
                <p className="text-sm font-medium text-foreground">{option.title}</p>
                <p className="mt-0.5 text-xs text-muted">{option.copy}</p>
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {isRts ? (
              <div>
                <label className="field-label" htmlFor="sell-stock">
                  Quantity in stock
                </label>
                <input
                  id="sell-stock"
                  type="number"
                  min="1"
                  step="1"
                  value={quantityAvailable}
                  onChange={(e) => setQuantityAvailable(e.target.value)}
                  className="field w-full"
                />
              </div>
            ) : (
              <div>
                <label className="field-label" htmlFor="sell-days">
                  Days to craft
                </label>
                <input
                  id="sell-days"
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
              <label className="field-label" htmlFor="sell-delivery-fee">
                Delivery fee ({priceCurrency})
              </label>
              <input
                id="sell-delivery-fee"
                type="number"
                min="0"
                step="any"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="field w-full"
              />
            </div>

            <div>
              <label className="field-label" htmlFor="sell-fee-payer">
                Delivery paid by
              </label>
              <select
                id="sell-fee-payer"
                value={deliveryFeePayer}
                onChange={(e) => setDeliveryFeePayer(e.target.value as DeliveryFeePayer)}
                className="field w-full"
              >
                <option value="artisan">Artisan (Free to buyer)</option>
                <option value="buyer">Buyer covers fee</option>
              </select>
            </div>
          </div>

          <details className="mt-5 border-t border-border pt-4">
            <summary className="cursor-pointer text-xs font-medium text-secondary hover:text-foreground">
              Optional: materials & offers
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="field-label" htmlFor="sell-materials">
                  Materials used
                </label>
                <input
                  id="sell-materials"
                  value={materials}
                  onChange={(e) => setMaterials(e.target.value)}
                  placeholder="e.g. sisal, sweet grass, natural dye"
                  className="field w-full"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={isBiddingEnabled}
                    onChange={(e) => setIsBiddingEnabled(e.target.checked)}
                    className="size-4 rounded border-border accent-accent"
                  />
                  Allow buyers to make offers instead of fixed price
                </label>
              </div>
            </div>
          </details>
        </section>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-muted">
            Free to list. Manage or remove your craft anytime in{" "}
            <Link href="/sell/my-listings" className="font-medium text-accent hover:underline">
              My listings
            </Link>
            .
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary px-8"
          >
            {submitting ? "Publishing..." : "Publish listing"}
          </button>
        </div>
      </form>
    </div>
  );
}
