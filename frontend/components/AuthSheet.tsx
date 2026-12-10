"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useSession, type UserRole } from "@/components/SessionContext";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";

export function AuthSheet() {
  const router = useRouter();
  const { toast } = useToast();
  const {
    user,
    firebaseConfigured,
    authSheetOpen,
    authIntent,
    closeAuthSheet,
    continueWithGoogle,
    signInInstant,
    upgradeRole,
    signOut,
  } = useSession();

  const [role, setRole] = useState<UserRole>(
    firebaseConfigured && authIntent === "admin" ? "buyer" : authIntent,
  );
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- align role selection with caller intent
    setRole(firebaseConfigured && authIntent === "admin" ? "buyer" : authIntent);
    setError(null);
  }, [authIntent, authSheetOpen, firebaseConfigured]);

  useEffect(() => {
    if (!authSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuthSheet();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authSheetOpen, closeAuthSheet]);

  if (!authSheetOpen) return null;

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await continueWithGoogle(role);
      toast({ title: "Signed in", description: "Welcome to Handi." });
      if (role === "seller") router.push("/dashboard");
      if (!firebaseConfigured && role === "admin") router.push("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in with Google.");
    } finally {
      setBusy(false);
    }
  };

  const handleInstantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!contact.trim()) {
      setError("Enter your phone number or email.");
      return;
    }
    signInInstant({
      name: name.trim(),
      emailOrPhone: contact.trim(),
      role,
    });
    toast({ title: "Welcome to Handi", description: "You're signed in." });
    if (role === "seller") router.push("/dashboard");
    if (role === "admin") router.push("/admin");
  };

  const handleActivateSeller = async () => {
    setBusy(true);
    setError(null);
    try {
      await upgradeRole("seller");
      closeAuthSheet();
      router.push("/sell/new");
      toast({ title: "Artisan Studio activated" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not activate Artisan Studio.");
    } finally {
      setBusy(false);
    }
  };

  const roleChoices: Array<{ id: UserRole; label: string }> = firebaseConfigured
    ? [
        { id: "buyer", label: "Buyer" },
        { id: "seller", label: "Artisan" },
      ]
    : [
        { id: "buyer", label: "Buyer" },
        { id: "seller", label: "Artisan" },
        { id: "admin", label: "Admin" },
      ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close sign in"
        onClick={closeAuthSheet}
        className="fixed inset-0 bg-foreground/35 backdrop-blur-[1px]"
      />

      <div
        role="dialog"
        aria-label={user ? "Account" : "Sign in"}
        className="relative z-10 w-full max-w-md rounded-t-3xl border border-border bg-surface p-6 shadow-lifted sm:rounded-2xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-border sm:hidden" aria-hidden="true" />

        {user ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
              <div className="flex min-w-0 items-center gap-3">
                {user.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.photoUrl}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="size-11 rounded-full border border-border object-cover"
                  />
                ) : (
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-foreground">{user.name}</p>
                  <p className="truncate text-xs text-muted">
                    {user.phone || user.email} ·{" "}
                    {user.isAdmin ? "Super Admin" : user.isSeller ? "Artisan Studio" : "Buyer"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAuthSheet}
                aria-label="Close"
                className="flex size-10 items-center justify-center rounded-lg text-secondary hover:bg-surface-muted"
              >
                ✕
              </button>
            </div>

            <nav className="grid gap-1.5" aria-label="Account shortcuts">
              <Link
                href="/account"
                onClick={closeAuthSheet}
                className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium text-foreground hover:bg-surface-muted"
              >
                <span>Account &amp; Verification</span>
                <span className="text-muted">→</span>
              </Link>
              <Link
                href="/orders"
                onClick={closeAuthSheet}
                className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium text-foreground hover:bg-surface-muted"
              >
                <span>My Orders &amp; Delivery</span>
                <span className="text-muted">→</span>
              </Link>
              <Link
                href="/my-bids"
                onClick={closeAuthSheet}
                className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium text-foreground hover:bg-surface-muted"
              >
                <span>My Offers</span>
                <span className="text-muted">→</span>
              </Link>
              {user.isSeller ? (
                <>
                  <Link
                    href="/dashboard"
                    onClick={closeAuthSheet}
                    className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium text-foreground hover:bg-surface-muted"
                  >
                    <span>Seller Studio &amp; Earnings</span>
                    <span className="text-muted">→</span>
                  </Link>
                  <Link
                    href="/sell/new"
                    onClick={closeAuthSheet}
                    className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium text-foreground hover:bg-surface-muted"
                  >
                    <span>List a New Craft</span>
                    <span className="text-muted">→</span>
                  </Link>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleActivateSeller()}
                  className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-left text-sm font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
                >
                  <span>{busy ? "Activating studio..." : "Start Selling Crafts"}</span>
                  <span className="text-muted">→</span>
                </button>
              )}
              {user.isAdmin ? (
                <Link
                  href="/admin"
                  onClick={closeAuthSheet}
                  className="flex min-h-[44px] items-center justify-between rounded-xl bg-accent-soft px-3.5 text-sm font-semibold text-accent-strong"
                >
                  <span>Super Admin Console</span>
                  <span>→</span>
                </Link>
              ) : !firebaseConfigured ? (
                <button
                  type="button"
                  onClick={() => {
                    void upgradeRole("admin");
                    closeAuthSheet();
                    router.push("/admin");
                    toast({ title: "Admin preview enabled" });
                  }}
                  className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-left text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground"
                >
                  <span>Preview Super Admin Console</span>
                  <span>→</span>
                </button>
              ) : null}
            </nav>

            {error && <p className="text-xs text-danger">{error}</p>}

            <div className="border-t border-border pt-3">
              <button
                type="button"
                onClick={() => void signOut()}
                className="btn btn-danger-ghost w-full justify-center"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="heading text-2xl text-foreground">
                  {role === "admin"
                    ? "Admin sign in"
                    : role === "seller"
                      ? "Open your Seller Studio"
                      : "Sign in to Handi"}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {firebaseConfigured
                    ? "Sign in with Google to buy, sell, and manage escrow orders."
                    : "One tap with Google, or enter your phone or email."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeAuthSheet}
                aria-label="Close"
                className="flex size-10 items-center justify-center rounded-lg text-secondary hover:bg-surface-muted"
              >
                ✕
              </button>
            </div>

            {/* Role switch */}
            <div
              className={cn(
                "grid gap-1 rounded-xl border border-border bg-surface-muted p-1",
                roleChoices.length === 2 ? "grid-cols-2" : "grid-cols-3",
              )}
            >
              {roleChoices.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRole(item.id)}
                  className={cn(
                    "min-h-[38px] rounded-lg text-xs font-medium transition-colors",
                    role === item.id
                      ? "bg-surface text-foreground shadow-soft"
                      : "text-secondary hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleGoogle()}
              disabled={busy}
              className="btn btn-primary min-h-[48px] w-full text-sm"
            >
              {busy ? "Signing in..." : "Continue with Google"}
            </button>

            {error && <p className="text-xs text-danger">{error}</p>}

            {!firebaseConfigured && (
              <>
                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-border" />
                  <span className="px-3 text-xs text-muted">or quick sign in</span>
                  <div className="flex-1 border-t border-border" />
                </div>

                <form onSubmit={handleInstantSubmit} className="space-y-3">
                  <div>
                    <label className="field-label" htmlFor="auth-name">
                      Your name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aline Mukamana"
                      className="field w-full"
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="auth-contact">
                      Phone or email
                    </label>
                    <input
                      id="auth-contact"
                      type="text"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="0788 123 456 or you@example.com"
                      className="field w-full"
                    />
                  </div>
                  <button type="submit" className="btn btn-secondary min-h-[44px] w-full">
                    Continue
                  </button>
                </form>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
