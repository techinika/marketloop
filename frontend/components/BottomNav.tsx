"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { useCart } from "@/components/CartContext";
import { useSession } from "@/components/SessionContext";
import { cn } from "@/lib/cn";

type NavItem = {
  id: string;
  label: string;
  href?: string;
  onClick?: () => void;
  active: boolean;
  badge?: number;
  icon: (active: boolean) => React.ReactNode;
};

function isSellerPath(pathname: string): boolean {
  return (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/sell") ||
    pathname.startsWith("/wallet")
  );
}

function isAdminPath(pathname: string): boolean {
  return pathname.startsWith("/admin");
}

function BottomNavInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { count, openCart } = useCart();
  const { user, openAuthSheet } = useSession();

  const tabParam = searchParams.get("tab");
  const inAdmin = isAdminPath(pathname) && Boolean(user?.isAdmin);
  const inSeller = !inAdmin && isSellerPath(pathname) && Boolean(user?.isSeller);

  const items: NavItem[] = inAdmin
    ? [
        {
          id: "reports",
          label: "Reports",
          href: "/admin",
          active: pathname === "/admin",
          icon: (active) => (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
              <path d="M3 3v18h18" />
              <path d="M18 17V9" />
              <path d="M13 17V5" />
              <path d="M8 17v-3" />
            </svg>
          ),
        },
        {
          id: "orders",
          label: "Orders",
          href: "/admin/orders",
          active: pathname.startsWith("/admin/orders"),
          icon: (active) => (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
              <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
              <rect width="6" height="4" x="9" y="3" rx="1" />
              <path d="M9 12h6" />
              <path d="M9 16h4" />
            </svg>
          ),
        },
        {
          id: "artisans",
          label: "Artisans",
          href: "/admin/users",
          active: pathname.startsWith("/admin/users"),
          icon: (active) => (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          ),
        },
        {
          id: "verify",
          label: "Verify",
          href: "/admin/verifications",
          active: pathname.startsWith("/admin/verifications"),
          icon: (active) => (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ),
        },
        {
          id: "shop",
          label: "Store",
          href: "/",
          active: false,
          icon: () => (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
          ),
        },
      ]
    : inSeller
      ? [
          {
            id: "overview",
            label: "Overview",
            href: "/dashboard",
            active: pathname === "/dashboard" && tabParam !== "products" && tabParam !== "purchases",
            icon: (active) => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <rect width="7" height="9" x="3" y="3" rx="1" />
                <rect width="7" height="5" x="14" y="3" rx="1" />
                <rect width="7" height="9" x="14" y="12" rx="1" />
                <rect width="7" height="5" x="3" y="16" rx="1" />
              </svg>
            ),
          },
          {
            id: "products",
            label: "Products",
            href: "/dashboard?tab=products",
            active:
              (pathname === "/dashboard" && tabParam === "products") ||
              pathname.startsWith("/sell/my-listings"),
            icon: (active) => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <path d="m7.5 4.27 9 5.15" />
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </svg>
            ),
          },
          {
            id: "add",
            label: "Add craft",
            href: "/sell/new",
            active: pathname === "/sell/new",
            icon: (active) => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.85} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v8" />
                <path d="M8 12h8" />
              </svg>
            ),
          },
          {
            id: "orders",
            label: "Orders",
            href: "/dashboard?tab=purchases",
            active: pathname === "/dashboard" && tabParam === "purchases",
            icon: (active) => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            ),
          },
          {
            id: "shop",
            label: "Store",
            href: "/",
            active: false,
            icon: () => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            ),
          },
        ]
      : [
          {
            id: "home",
            label: "Home",
            href: "/",
            active: pathname === "/",
            icon: (active) => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            ),
          },
          {
            id: "discover",
            label: "Discover",
            href: "/explore",
            active: pathname === "/explore" || pathname.startsWith("/c/"),
            icon: (active) => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            ),
          },
          {
            id: "bag",
            label: "Bag",
            onClick: openCart,
            active: false,
            badge: count,
            icon: () => (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            ),
          },
          user
            ? user.isSeller
              ? {
                  id: "studio",
                  label: "Studio",
                  href: "/dashboard",
                  active: isSellerPath(pathname),
                  icon: (active) => (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                      <path d="M3 3v18h18" />
                      <path d="m19 9-5 5-4-4-3 3" />
                    </svg>
                  ),
                }
              : {
                  id: "orders",
                  label: "Orders",
                  href: "/orders",
                  active: pathname.startsWith("/orders"),
                  icon: (active) => (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                      <rect width="6" height="4" x="9" y="3" rx="1" />
                      <path d="M9 12h6" />
                      <path d="M9 16h4" />
                    </svg>
                  ),
                }
            : {
                id: "artisans",
                label: "Artisans",
                href: "/artisan",
                active: pathname.startsWith("/artisan"),
                icon: (active) => (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                ),
              },
          {
            id: "account",
            label: user ? user.name.split(" ")[0]! : "Sign in",
            onClick: () => openAuthSheet("buyer"),
            active: false,
            icon: () =>
              user ? (
                <span className="flex size-5 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-strong">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              ),
          },
        ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {items.map((item) => {
          const content = (
            <span className="relative flex flex-col items-center justify-center gap-0.5">
              <span className="relative flex items-center justify-center">
                {item.icon(item.active)}
                {item.badge && item.badge > 0 ? (
                  <span className="tabular-nums-price absolute -right-2 -top-1 flex min-w-4 h-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
                    {item.badge > 9 ? "9+" : item.badge}
                  </span>
                ) : null}
              </span>
              <span className="max-w-[64px] truncate text-[11px] leading-tight whitespace-nowrap">
                {item.label}
              </span>
              {item.active && (
                <span className="absolute -top-2 h-0.5 w-6 rounded-full bg-accent" aria-hidden="true" />
              )}
            </span>
          );

          const sharedClass = cn(
            "flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg px-1 py-1 transition-colors",
            item.active
              ? "font-semibold text-accent-strong"
              : "font-medium text-secondary hover:text-foreground",
          );

          if (item.href) {
            return (
              <Link key={item.id} href={item.href} className={sharedClass}>
                {content}
              </Link>
            );
          }

          return (
            <button key={item.id} type="button" onClick={item.onClick} className={sharedClass}>
              {content}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function BottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavInner />
    </Suspense>
  );
}
