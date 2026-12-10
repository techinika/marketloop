"use client";

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { useSession } from "@/components/SessionContext";
import { useCart } from "@/components/CartContext";
import { NotificationBell } from "@/components/NotificationBell";
import { HandiLogo } from "@/components/BrandMark";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";

type NavLinkItem = {
  id: string;
  label: string;
  href: string;
  active: boolean;
  icon: ReactNode;
};

function SidebarLinks({ mode, userUid }: { mode: "seller" | "admin"; userUid: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const links: NavLinkItem[] =
    mode === "admin"
      ? [
          {
            id: "reports",
            label: "Platform Reports",
            href: "/admin",
            active: pathname === "/admin",
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="M3 3v18h18" />
                <path d="M18 17V9" />
                <path d="M13 17V5" />
                <path d="M8 17v-3" />
              </svg>
            ),
          },
          {
            id: "orders",
            label: "All Orders & Escrow",
            href: "/admin/orders",
            active: pathname.startsWith("/admin/orders"),
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                <rect width="6" height="4" x="9" y="3" rx="1" />
                <path d="M9 12h6" />
                <path d="M9 16h4" />
              </svg>
            ),
          },
          {
            id: "users",
            label: "Artisans & Studios",
            href: "/admin/users",
            active: pathname.startsWith("/admin/users"),
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            ),
          },
          {
            id: "verifications",
            label: "Verifications",
            href: "/admin/verifications",
            active: pathname.startsWith("/admin/verifications"),
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            ),
          },
        ]
      : [
          {
            id: "overview",
            label: "Earnings & Reports",
            href: "/dashboard",
            active: pathname === "/dashboard" && tabParam !== "products" && tabParam !== "purchases",
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <rect width="7" height="9" x="3" y="3" rx="1" />
                <rect width="7" height="5" x="14" y="3" rx="1" />
                <rect width="7" height="9" x="14" y="12" rx="1" />
                <rect width="7" height="5" x="3" y="16" rx="1" />
              </svg>
            ),
          },
          {
            id: "products",
            label: "Products & Stock",
            href: "/dashboard?tab=products",
            active:
              (pathname === "/dashboard" && tabParam === "products") ||
              pathname.startsWith("/sell/my-listings"),
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="m7.5 4.27 9 5.15" />
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </svg>
            ),
          },
          {
            id: "add",
            label: "Add New Craft",
            href: "/sell/new",
            active: pathname === "/sell/new",
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v8" />
                <path d="M8 12h8" />
              </svg>
            ),
          },
          {
            id: "purchases",
            label: "My Purchases",
            href: "/dashboard?tab=purchases",
            active: pathname === "/dashboard" && tabParam === "purchases",
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            ),
          },
          {
            id: "wallet",
            label: "Wallet & Payouts",
            href: "/wallet",
            active: pathname.startsWith("/wallet"),
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
              </svg>
            ),
          },
          {
            id: "storefront",
            label: "Storefront Profile",
            href: "/dashboard/storefront",
            active: pathname.startsWith("/dashboard/storefront"),
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
                <path d="M2 7h20" />
              </svg>
            ),
          },
          {
            id: "portfolio",
            label: "Public Portfolio",
            href: `/artisan/${userUid}`,
            active: pathname === `/artisan/${userUid}`,
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
                <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            ),
          },
        ];

  return (
    <nav className="space-y-1" aria-label={mode === "admin" ? "Admin Console" : "Seller Studio"}>
      {links.map((link) => (
        <Link
          key={link.id}
          href={link.href}
          className={cn(
            "flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            link.active
              ? "bg-accent-soft text-accent-strong font-semibold"
              : "text-secondary hover:bg-surface-muted hover:text-foreground",
          )}
        >
          <span className={link.active ? "text-accent-strong" : "text-muted"}>{link.icon}</span>
          <span className="truncate">{link.label}</span>
        </Link>
      ))}
    </nav>
  );
}

function WorkspaceAuthGate({ mode }: { mode: "seller" | "admin" }) {
  const { toast } = useToast();
  const {
    user,
    firebaseConfigured,
    continueWithGoogle,
    openAuthSheet,
    upgradeRole,
    signOut,
  } = useSession();
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await continueWithGoogle(mode === "admin" && firebaseConfigured ? "buyer" : mode);
      toast({
        title: mode === "admin" ? "Signed in" : "Seller Studio opened",
      });
    } catch (err) {
      toast({
        title: "Sign in failed",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleActivateSeller = async () => {
    setBusy(true);
    try {
      await upgradeRole("seller");
      toast({ title: "Seller Studio activated" });
    } catch (err) {
      toast({
        title: "Activation failed",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur-sm sm:px-8">
        <Link href="/" className="heading inline-flex items-center gap-2 text-lg text-foreground">
          <HandiLogo size={22} />
          <span>Handi</span>
        </Link>
        <Link href="/" className="text-sm font-medium text-secondary hover:text-foreground">
          ← Storefront
        </Link>
      </header>

      <div className="flex flex-1 items-center justify-center px-4 py-12 pb-24">
        <div className="card w-full max-w-md p-7 sm:p-8">
          <p className="eyebrow text-accent-strong">
            {mode === "admin" ? "Super Admin Authorization" : "Artisan Workspace"}
          </p>
          <h1 className="heading mt-2 text-2xl text-foreground sm:text-3xl">
            {mode === "admin"
              ? user && firebaseConfigured
                ? "Administrator access required"
                : "Authorize Admin Console"
              : user
                ? "Open your Seller Studio"
                : "Sign in to Seller Studio"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-secondary">
            {mode === "admin"
              ? user && firebaseConfigured
                ? "This account does not have administrator permissions. Sign in with an authorized administrator account."
                : "Access whole-platform sales reports, escrow settlements, artisan studios, and identity reviews."
              : "View net earnings, manage stock, publish crafts, and track buyer orders in one calm workspace."}
          </p>

          <div className="mt-6 space-y-3">
            {mode === "admin" && user && !user.isAdmin ? (
              <>
                <div className="rounded-xl border border-border bg-background px-4 py-3 text-xs text-secondary">
                  Signed in as <span className="font-semibold text-foreground">{user.name}</span> ({user.email})
                </div>
                {!firebaseConfigured ? (
                  <button
                    type="button"
                    onClick={() => {
                      void upgradeRole("admin");
                      toast({ title: "Super Admin preview authorized" });
                    }}
                    className="btn btn-primary min-h-[48px] w-full"
                  >
                    Authorize Admin Preview
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="btn btn-primary min-h-[48px] w-full"
                  >
                    Sign out &amp; switch account
                  </button>
                )}
                <Link href="/" className="btn btn-secondary min-h-[44px] w-full">
                  Return to storefront
                </Link>
              </>
            ) : mode === "seller" && user && !user.isSeller ? (
              <>
                <div className="rounded-xl border border-border bg-background px-4 py-3 text-xs text-secondary">
                  Signed in as <span className="font-semibold text-foreground">{user.name}</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleActivateSeller()}
                  className="btn btn-primary min-h-[48px] w-full"
                >
                  {busy ? "Activating..." : "Activate Artisan Studio"}
                </button>
                <Link href="/orders" className="btn btn-secondary min-h-[44px] w-full">
                  View my buyer orders
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleGoogle()}
                  disabled={busy}
                  className="btn btn-primary min-h-[48px] w-full"
                >
                  {busy ? "Signing in..." : "Continue with Google"}
                </button>
                {!firebaseConfigured && (
                  <button
                    type="button"
                    onClick={() => openAuthSheet(mode)}
                    className="btn btn-secondary min-h-[44px] w-full"
                  >
                    Sign in with phone or email
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkspaceShell({
  mode,
  children,
}: {
  mode: "seller" | "admin";
  children: ReactNode;
}) {
  const { user, loading, openAuthSheet } = useSession();
  const { count, openCart } = useCart();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="flex flex-col items-center gap-3">
          <div className="skeleton h-6 w-40 rounded-lg" />
          <p className="text-xs text-muted">Loading workspace...</p>
        </div>
      </div>
    );
  }

  const authorized = mode === "admin" ? Boolean(user?.isAdmin) : Boolean(user?.isSeller);

  if (!authorized || !user) {
    return <WorkspaceAuthGate mode={mode} />;
  }

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* Desktop Sidebar */}
      <aside className="hidden border-r border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:p-4">
        <div className="space-y-6 overflow-y-auto">
          <div className="flex items-center justify-between px-2 pt-1">
            <div>
              <Link href="/" className="heading inline-flex items-center gap-2 text-xl text-foreground">
                <HandiLogo size={24} />
                <span>Handi</span>
              </Link>
              <p className="mt-0.5 text-xs text-muted">
                {mode === "admin" ? "Super Admin" : "Seller Studio"}
              </p>
            </div>
            <NotificationBell />
          </div>

          <Suspense fallback={null}>
            <SidebarLinks mode={mode} userUid={user.uid} />
          </Suspense>

          <div className="space-y-1 border-t border-border pt-4">
            {mode === "seller" && user.isAdmin && (
              <Link
                href="/admin"
                className="flex min-h-[40px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-secondary hover:bg-surface-muted hover:text-foreground"
              >
                <span>Super Admin Console</span>
                <span className="text-xs text-muted">→</span>
              </Link>
            )}
            {mode === "admin" && (
              <Link
                href="/dashboard"
                className="flex min-h-[40px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-secondary hover:bg-surface-muted hover:text-foreground"
              >
                <span>Seller Studio</span>
                <span className="text-xs text-muted">→</span>
              </Link>
            )}
            <Link
              href="/"
              className="flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-secondary hover:bg-surface-muted hover:text-foreground"
            >
              <span>← Back to Marketplace</span>
            </Link>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openAuthSheet(mode)}
          className="mt-4 flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 text-left transition-colors hover:bg-surface-muted"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-strong">
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{user.name}</span>
            <span className="block truncate text-[11px] text-muted">
              {user.isAdmin ? "Super Admin" : "Artisan Studio"}
            </span>
          </span>
        </button>
      </aside>

      {/* Mobile Header + Workspace Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur-sm lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href={mode === "admin" ? "/admin" : "/dashboard"} className="heading inline-flex items-center gap-2 text-lg text-foreground whitespace-nowrap">
              <HandiLogo size={22} />
              <span>{mode === "admin" ? "Handi Admin" : "Handi Studio"}</span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
            {mode === "seller" && (
              <button
                type="button"
                onClick={openCart}
                aria-label={`Shopping bag with ${count} items`}
                className="relative flex size-11 items-center justify-center rounded-lg text-secondary hover:bg-surface-muted hover:text-foreground"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                  <path d="M3 6h18" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
                {count > 0 && (
                  <span className="tabular-nums-price absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
                    {count}
                  </span>
                )}
              </button>
            )}
            <NotificationBell />
            <button
              type="button"
              onClick={() => openAuthSheet(mode)}
              aria-label="Account and workspace options"
              className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-muted"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-strong">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-10 lg:py-10 lg:pb-12">
          {children}
        </div>
      </div>
    </div>
  );
}
