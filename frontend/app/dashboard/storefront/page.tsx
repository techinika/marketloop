"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Link from "next/link";

import { useSession } from "@/components/SessionContext";
import { SellerBrandMark } from "@/components/BrandMark";
import {
  fileToDataUrl,
  getLocalStorefrontProfile,
  saveLocalStorefrontProfile,
} from "@/lib/localMarket";
import { fetchArtisanProfile, updateArtisanProfile } from "@/lib/products";
import { prepareImageFile, presignUploads, uploadToPresignedUrl } from "@/lib/upload";
import { useToast } from "@/components/ui/Toast";
import { FieldSkeleton } from "@/components/ui/Skeleton";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { sanitizeDescription, stripHtml } from "@/lib/html";

const MAX_STORE_NAME = 60;
const MAX_STORE_REGION = 60;
const MAX_BIO = 500;
const MAX_BIO_HTML = 5000;
const MAX_SPECIALTIES = 10;
const MAX_SPECIALTY_LEN = 30;

export default function StorefrontSettingsPage() {
  const { user, firebaseUser } = useSession();
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [storeName, setStoreName] = useState("");
  const [artisanName, setArtisanName] = useState("");
  const [storeRegion, setStoreRegion] = useState("");
  const [storeBio, setStoreBio] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [specialtyDraft, setSpecialtyDraft] = useState("");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const localStored = getLocalStorefrontProfile();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate storefront fields from active profile
    setArtisanName(localStored?.artisanName ?? user.name);

    if (!firebaseUser) {
      setStoreName(localStored?.storeName ?? user.name);
      setStoreRegion(localStored?.storeRegion ?? "Kigali, Rwanda");
      setStoreBio(localStored?.storeBio ?? "");
      setLogoUrl(localStored?.logoUrl ?? user.photoUrl ?? null);
      setSpecialties(localStored?.specialties ?? []);
      return;
    }

    setLoading(true);
    void fetchArtisanProfile(firebaseUser.uid)
      .then((profile) => {
        if (cancelled) return;
        setStoreName(profile.artisan.storeName ?? localStored?.storeName ?? "");
        setStoreRegion(profile.artisan.storeRegion ?? localStored?.storeRegion ?? "");
        setStoreBio(profile.artisan.storeBio ?? localStored?.storeBio ?? "");
        setLogoUrl(profile.artisan.photoUrl ?? localStored?.logoUrl ?? null);
        setSpecialties(profile.artisan.specialties ?? localStored?.specialties ?? []);
      })
      .catch(() => {
        if (cancelled) return;
        if (localStored) {
          setStoreName(localStored.storeName ?? user.name);
          setStoreRegion(localStored.storeRegion ?? "Kigali, Rwanda");
          setStoreBio(localStored.storeBio ?? "");
          setLogoUrl(localStored.logoUrl ?? null);
          setSpecialties(localStored.specialties ?? []);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, firebaseUser]);

  const handleLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingLogo(true);
    try {
      const prepared = await prepareImageFile(file);
      if (firebaseUser) {
        try {
          const [presign] = await presignUploads([prepared]);
          if (presign) {
            await uploadToPresignedUrl(presign, prepared);
            setLogoUrl(presign.key);
            toast({ title: "Studio logo uploaded" });
            return;
          }
        } catch {
          // Fall back to inline data URL below when presign isn't configured
        }
      }
      const dataUrl = await fileToDataUrl(prepared);
      setLogoUrl(dataUrl);
      toast({ title: "Studio logo selected" });
    } catch (err) {
      toast({
        title: "Could not load logo",
        description: err instanceof Error ? err.message : "Try a PNG or JPG under 5MB.",
        variant: "error",
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const addSpecialty = () => {
    const value = specialtyDraft.trim();
    if (!value) return;
    if (value.length > MAX_SPECIALTY_LEN) {
      toast({
        title: "Specialty is too long",
        description: `Keep each specialty under ${MAX_SPECIALTY_LEN} characters.`,
        variant: "error",
      });
      return;
    }
    if (specialties.some((s) => s.toLowerCase() === value.toLowerCase())) {
      setSpecialtyDraft("");
      return;
    }
    if (specialties.length >= MAX_SPECIALTIES) {
      toast({
        title: "That's the limit",
        description: `You can add up to ${MAX_SPECIALTIES} specialties.`,
        variant: "error",
      });
      return;
    }
    setSpecialties((prev) => [...prev, value]);
    setSpecialtyDraft("");
  };

  const removeSpecialty = (value: string) => {
    setSpecialties((prev) => prev.filter((s) => s !== value));
  };

  const handleSave = async () => {
    const plainBio = stripHtml(storeBio);
    if (plainBio.length > MAX_BIO) {
      toast({
        title: "Your story is a little long",
        description: `Keep your bio within ${MAX_BIO} characters (currently ${plainBio.length}).`,
        variant: "error",
      });
      return;
    }
    const cleanBioHtml = plainBio ? sanitizeDescription(storeBio).slice(0, MAX_BIO_HTML) : "";

    setSaving(true);
    try {
      saveLocalStorefrontProfile({
        storeName: storeName.trim(),
        artisanName: artisanName.trim() || user?.name,
        storeRegion: storeRegion.trim(),
        storeBio: cleanBioHtml,
        logoUrl,
        specialties,
      });

      if (firebaseUser) {
        const canSendPhoto =
          logoUrl === null ||
          !logoUrl.startsWith("data:");
        await updateArtisanProfile({
          storeName: storeName.trim() || null,
          storeRegion: storeRegion.trim() || null,
          storeBio: cleanBioHtml || null,
          specialties,
          ...(canSendPhoto ? { photoUrl: logoUrl } : {}),
        });
      }
      toast({
        title: "Storefront updated",
        description: "Your studio brand, logo, and name now appear on your shop and invoices.",
      });
    } catch (err) {
      toast({
        title: "Couldn't save",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-5">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">Storefront &amp; Brand</h1>
          <p className="mt-1 text-sm text-muted">
            Your studio name, logo, and story appear on your public page, reports, and every customer invoice.
          </p>
        </div>
        <Link href={`/artisan/${user?.uid ?? "local-studio"}`} className="btn btn-secondary whitespace-nowrap">
          Public portfolio →
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-6">
          <section className="card p-6">
            <p className="text-sm font-medium text-foreground">Studio logo &amp; invoice stamp</p>
            <p className="mt-1 text-xs text-muted">
              Shown next to Handi&apos;s mark on all invoices, receipts, and studio statements.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background p-4">
              <SellerBrandMark
                storeName={storeName || user?.name || "Your Craft Studio"}
                artisanName={artisanName || user?.name || ""}
                logoUrl={logoUrl}
                region={storeRegion || "Kigali, Rwanda"}
                size="lg"
              />
              <div className="flex items-center gap-2">
                <label className="btn btn-secondary min-h-[40px] cursor-pointer px-3.5 text-xs">
                  {uploadingLogo ? "Uploading..." : logoUrl ? "Change logo" : "Upload logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleLogoChange(e)}
                    disabled={uploadingLogo}
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl(null)}
                    className="btn btn-danger-ghost min-h-[40px] px-3 text-xs"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="mt-5 space-y-4">
                <FieldSkeleton />
                <FieldSkeleton />
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="field-label">Brand / store name</span>
                  <input
                    type="text"
                    value={storeName}
                    maxLength={MAX_STORE_NAME}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Kigali Craft Studio"
                    className="field w-full"
                  />
                  <span className="text-xs text-muted">
                    Leave blank to use your account name. {MAX_STORE_NAME - storeName.length} characters left.
                  </span>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="field-label">Lead artisan / maker name</span>
                  <input
                    type="text"
                    value={artisanName}
                    maxLength={MAX_STORE_NAME}
                    onChange={(e) => setArtisanName(e.target.value)}
                    placeholder="e.g. Aline Mukamana"
                    className="field w-full"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="field-label">Region</span>
                  <input
                    type="text"
                    value={storeRegion}
                    maxLength={MAX_STORE_REGION}
                    onChange={(e) => setStoreRegion(e.target.value)}
                    placeholder="e.g. Kigali, Nyarugenge"
                    className="field w-full"
                  />
                </label>
              </div>
            )}
          </section>

          <section className="card p-6">
            <p className="text-sm font-medium text-foreground">Your story</p>
            <p className="mt-1 text-xs text-muted">
              Tell buyers about your craft, your workshop and what makes it special.
            </p>
            <div className="mt-4">
              <RichTextEditor
                id="storefront-bio"
                ariaLabel="Your studio story"
                value={storeBio}
                onChange={setStoreBio}
                placeholder="I've been weaving agaseke baskets for 12 years in Nyarugenge..."
              />
            </div>
            <p className="mt-1.5 text-xs text-muted">
              {stripHtml(storeBio).length}/{MAX_BIO} characters
            </p>
          </section>

          <section className="card p-6">
            <p className="text-sm font-medium text-foreground">Specialties</p>
            <p className="mt-1 text-xs text-muted">
              Add up to {MAX_SPECIALTIES} tags (e.g. Agaseke Baskets, Imigongo Art) so buyers find you by craft.
            </p>
            <div className="mt-4 flex gap-3">
              <input
                type="text"
                value={specialtyDraft}
                maxLength={MAX_SPECIALTY_LEN}
                onChange={(e) => setSpecialtyDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSpecialty();
                  }
                }}
                placeholder="Add a specialty and press Enter"
                className="field w-full"
              />
              <button
                type="button"
                onClick={addSpecialty}
                disabled={!specialtyDraft.trim() || specialties.length >= MAX_SPECIALTIES}
                className="btn btn-secondary shrink-0"
              >
                Add
              </button>
            </div>
            {specialties.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {specialties.map((s) => (
                  <li key={s}>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground">
                      {s}
                      <button
                        type="button"
                        onClick={() => removeSpecialty(s)}
                        aria-label={`Remove ${s}`}
                        className="flex size-4 items-center justify-center rounded opacity-70 transition-opacity hover:bg-surface-muted hover:opacity-100"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="size-3" aria-hidden="true">
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading || uploadingLogo}
              className="btn btn-primary"
            >
              {saving ? "Saving..." : "Save storefront"}
            </button>
          </div>
        </div>

        <aside className="card h-fit p-6">
          <p className="eyebrow">Portfolio Tips</p>
          <p className="mt-1 text-sm font-medium text-foreground">Tips for a great shop</p>
          <ul className="mt-4 flex flex-col gap-3 text-sm leading-6 text-secondary">
            <li className="flex gap-2.5">
              <span className="font-mono text-xs font-semibold text-accent-strong">01</span>
              <span>Upload a clean studio mark — it prints on every buyer invoice and your portfolio header.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-xs font-semibold text-accent-strong">02</span>
              <span>Use a clear store name buyers will remember.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-xs font-semibold text-accent-strong">03</span>
              <span>Mention your region so local buyers can find nearby makers.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-xs font-semibold text-accent-strong">04</span>
              <span>Verified sellers display a verification stamp that builds collector trust.</span>
            </li>
          </ul>
          <Link href="/account/verification" className="btn btn-secondary mt-5 w-full">
            Get verified
          </Link>
        </aside>
      </div>
    </div>
  );
}
