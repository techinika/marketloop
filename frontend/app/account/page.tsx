"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { useSession } from "@/components/SessionContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";

const VERIFICATION_TEXT: Record<string, { label: string; cls: string }> = {
  verified: { label: "Verified", cls: "text-success" },
  pending: { label: "Under review", cls: "text-warning" },
  rejected: { label: "Needs attention", cls: "text-danger" },
  unverified: { label: "Not verified", cls: "text-muted" },
};

export default function AccountPage() {
  const { user, backendProfile, loading, openAuthSheet, updateProfile } = useSession();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [savedDeliveryAddress, setSavedDeliveryAddress] = useState("");
  const [isSeller, setIsSeller] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync editable fields from session
    setName(user.name);
    setSavedDeliveryAddress(user.savedDeliveryAddress ?? "");
    setIsSeller(user.isSeller);
  }, [user]);

  if (loading) {
    return (
      <div className="container-page max-w-3xl py-10 pb-24 sm:py-14">
        <div className="skeleton h-8 w-48" />
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="skeleton h-64 w-full rounded-card" />
          <div className="skeleton h-64 w-full rounded-card" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container-page max-w-3xl py-10 pb-24 sm:py-14">
        <EmptyState
          icon="users"
          title="Sign in to view your account"
          description="Manage your name, saved delivery address, Artisan Studio mode, and verification status."
        >
          <button
            type="button"
            onClick={() => openAuthSheet("buyer")}
            className="btn btn-primary"
          >
            Sign in
          </button>
        </EmptyState>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Please enter your display name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateProfile({
        name: cleanName,
        savedDeliveryAddress: savedDeliveryAddress.trim() || null,
        isSeller,
      });
      toast({ title: "Account updated" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile changes.");
    } finally {
      setBusy(false);
    }
  };

  const phoneVerified = Boolean(backendProfile?.phoneVerifiedAt);
  const idStatus = VERIFICATION_TEXT[backendProfile?.verificationStatus ?? "unverified"] ?? VERIFICATION_TEXT.unverified;

  return (
    <div className="container-page max-w-4xl py-8 pb-24 sm:py-12 lg:pb-14">
      <div className="border-b border-border pb-5">
        <p className="eyebrow">Account settings</p>
        <h1 className="heading mt-2 text-2xl text-foreground sm:text-3xl">{user.name}</h1>
        <p className="mt-1 text-sm text-muted">
          {user.email || user.phone} ·{" "}
          {user.isAdmin ? "Super Admin" : user.isSeller ? "Artisan Studio" : "Buyer"}
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <form onSubmit={handleSave} className="card space-y-5 p-6">
          <div>
            <h2 className="text-base font-semibold text-foreground">Profile &amp; delivery</h2>
            <p className="mt-0.5 text-xs text-muted">
              Changes sync across your purchases, invoices, and Artisan Studio.
            </p>
          </div>

          <div>
            <label className="field-label" htmlFor="account-name">
              Display name
            </label>
            <input
              id="account-name"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field w-full"
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="account-address">
              Default delivery address
            </label>
            <input
              id="account-address"
              type="text"
              maxLength={300}
              value={savedDeliveryAddress}
              onChange={(e) => setSavedDeliveryAddress(e.target.value)}
              placeholder="e.g. Kimihurura, Kigali — street, house or landmark"
              className="field w-full"
            />
            <p className="mt-1.5 text-xs text-muted">
              Automatically prefilled at checkout.
            </p>
          </div>

          <label
            htmlFor="account-seller-toggle"
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-4 select-none"
          >
            <input
              id="account-seller-toggle"
              type="checkbox"
              checked={isSeller}
              disabled={user.isAdmin}
              onChange={(e) => setIsSeller(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 rounded border-border accent-accent"
            />
            <span className="text-sm leading-5">
              <span className="block font-medium text-foreground">Enable Artisan Studio</span>
              <span className="block text-xs text-muted">
                Publish handcrafts, manage ready-to-ship stock or commissions, and receive payouts.
              </span>
            </span>
          </label>

          {error && <p className="text-sm text-danger">{error}</p>}

          <div className="flex justify-end border-t border-border pt-4">
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>

        <div className="space-y-6">
          <section className="card space-y-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">Trust &amp; verification</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Confirm your phone number and ID document.
                </p>
              </div>
            </div>

            <dl className="divide-y divide-border text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-secondary">Phone number</dt>
                <dd className={cn("text-xs font-semibold", phoneVerified ? "text-success" : "text-muted")}>
                  {phoneVerified ? user.phone || "Verified" : "Not verified"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-secondary">Identity document</dt>
                <dd className={cn("text-xs font-semibold", idStatus.cls)}>{idStatus.label}</dd>
              </div>
            </dl>

            <Link href="/account/verification" className="btn btn-secondary w-full">
              Manage verification
            </Link>
          </section>

          <section className="card space-y-2 p-6">
            <h2 className="text-base font-semibold text-foreground">Quick links</h2>
            <nav className="grid gap-1 pt-1 text-sm">
              <Link href="/orders" className="flex items-center justify-between rounded-lg px-2 py-2 text-foreground hover:bg-surface-muted">
                <span>My orders &amp; escrow</span>
                <span className="text-muted">→</span>
              </Link>
              <Link href="/my-bids" className="flex items-center justify-between rounded-lg px-2 py-2 text-foreground hover:bg-surface-muted">
                <span>My offers</span>
                <span className="text-muted">→</span>
              </Link>
              {user.isSeller && (
                <>
                  <Link href="/dashboard" className="flex items-center justify-between rounded-lg px-2 py-2 text-foreground hover:bg-surface-muted">
                    <span>Seller Studio &amp; earnings</span>
                    <span className="text-muted">→</span>
                  </Link>
                  <Link href="/wallet" className="flex items-center justify-between rounded-lg px-2 py-2 text-foreground hover:bg-surface-muted">
                    <span>Wallet &amp; payouts</span>
                    <span className="text-muted">→</span>
                  </Link>
                </>
              )}
              {user.isAdmin && (
                <Link href="/admin" className="flex items-center justify-between rounded-lg px-2 py-2 font-medium text-accent-strong hover:bg-accent-soft">
                  <span>Super Admin Console</span>
                  <span>→</span>
                </Link>
              )}
            </nav>
          </section>
        </div>
      </div>
    </div>
  );
}
