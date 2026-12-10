"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";
import { useCart } from "@/components/CartContext";
import { useSession } from "@/components/SessionContext";
import { NotificationBell } from "@/components/NotificationBell";
import { HandiLogo } from "@/components/BrandMark";

function isWorkspaceRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/sell") ||
    pathname.startsWith("/wallet")
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { count, openCart } = useCart();
  const { user, openAuthSheet } = useSession();

  if (isWorkspaceRoute(pathname)) {
    return null;
  }

  const navLinks = user
    ? user.isSeller
      ? [
          { href: "/explore", label: "Discover" },
          { href: "/artisan", label: "Artisans" },
          { href: "/orders", label: "Orders" },
          { href: "/dashboard", label: "Studio" },
        ]
      : [
          { href: "/explore", label: "Discover" },
          { href: "/artisan", label: "Artisans" },
          { href: "/orders", label: "Orders" },
          { href: "/sell/new", label: "Sell Craft" },
        ]
    : [
        { href: "/explore", label: "Discover" },
        { href: "/artisan", label: "Artisans" },
        { href: "/sell/new", label: "Sell Craft" },
      ];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
      {/* Mobile Header */}
      <div className="container-page flex h-14 items-center justify-between gap-3 lg:hidden">
        <Link
          href="/"
          className="heading inline-flex items-center gap-2 text-xl text-foreground whitespace-nowrap shrink-0"
        >
          <HandiLogo size={24} />
          <span>Handi</span>
        </Link>

        <div className="flex items-center gap-1">
          <Link
            href="/explore"
            aria-label="Search crafts"
            className="flex size-10 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </Link>

          <button
            type="button"
            onClick={openCart}
            aria-label={`Shopping bag with ${count} items`}
            className="relative flex size-10 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            {count > 0 && (
              <span className="tabular-nums-price absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
                {count > 9 ? "9+" : count}
              </span>
            )}
          </button>

          <NotificationBell />

          <button
            type="button"
            onClick={() => openAuthSheet("buyer")}
            aria-label={user ? "Account menu" : "Sign in"}
            className="flex min-h-[40px] items-center justify-center rounded-lg px-2 text-xs font-medium text-foreground hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            {user ? (
              <span className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-strong">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
            ) : (
              <span className="rounded-md border border-border bg-surface px-2.5 py-1.5">
                Sign in
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Desktop Header — strict 3-zone top bar */}
      <div className="container-page hidden h-16 items-center justify-between gap-8 lg:flex">
        <Link
          href="/"
          className="heading inline-flex items-center gap-2.5 text-[22px] text-foreground whitespace-nowrap shrink-0"
        >
          <HandiLogo size={26} />
          <span>Handi</span>
        </Link>

        <nav className="flex items-center gap-8" aria-label="Main">
          {navLinks.map((link) => {
            const active =
              link.href === "/explore"
                ? pathname === "/explore" || pathname.startsWith("/c/")
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors",
                  active
                    ? "text-foreground after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:bg-foreground"
                    : "text-secondary hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationBell />

          <button
            type="button"
            onClick={() => openAuthSheet("buyer")}
            aria-label={user ? `Account: ${user.name}` : "Sign in"}
            className="flex h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-secondary transition-colors hover:bg-surface-muted hover:text-foreground whitespace-nowrap shrink-0"
          >
            {user ? (
              <>
                <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-strong">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[110px] truncate text-foreground">
                  {user.name.split(" ")[0]}
                </span>
              </>
            ) : (
              <span>Sign in</span>
            )}
          </button>

          <button
            type="button"
            onClick={openCart}
            className="btn btn-primary min-h-[40px] px-4 text-sm"
            aria-label={`Shopping bag with ${count} items`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-4"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            <span className="tabular-nums-price whitespace-nowrap">
              Bag{count > 0 ? ` (${count})` : ""}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
