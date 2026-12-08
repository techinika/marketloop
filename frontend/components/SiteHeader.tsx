"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";
import { useCart } from "@/components/CartContext";
import { AccountMenu } from "@/components/AccountMenu";
import { useMe } from "@/lib/useMe";

const NAV_LINKS = [
  { href: "/explore", label: "Discover" },
  { href: "/artisan", label: "Artisans" },
  { href: "/sell/new", label: "Sell Craft" },
  { href: "/dashboard", label: "Seller Hub" },
  { href: "/admin", label: "Admin" },
];

function MainHeader() {
  const pathname = usePathname();
  const { count, openCart } = useCart();
  const { firebaseUser } = useMe();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="container-page flex h-16 items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          href="/"
          className="heading text-xl text-foreground whitespace-nowrap shrink-0"
        >
          Handi
        </Link>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main">
          {NAV_LINKS.map((link) => {
            const active =
              link.href === "/explore"
                ? pathname === "/explore" || pathname.startsWith("/c/")
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "text-sm font-medium whitespace-nowrap shrink-0 transition-colors underline-offset-4 hover:text-foreground hover:underline",
                  active ? "text-foreground underline" : "text-secondary",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Primary action (Bag) + optional signed-in menu */}
        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser && <AccountMenu />}

          <button
            type="button"
            onClick={openCart}
            className="btn btn-primary h-10 px-4 text-sm"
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
            <span className="whitespace-nowrap">
              Bag{count > 0 ? ` (${count})` : ""}
            </span>
          </button>

          <button
            type="button"
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex size-10 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-muted hover:text-foreground md:hidden"
          >
            {mobileOpen ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5" aria-hidden="true">
                <path d="M4 6h16" />
                <path d="M4 12h16" />
                <path d="M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="border-t border-border bg-surface md:hidden" aria-label="Mobile">
          <div className="container-page flex flex-col gap-1 py-3">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/sell/my-listings"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              My Listings
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

function AdminHeader() {
  const pathname = usePathname();
  const links = [
    { href: "/admin", label: "Reports" },
    { href: "/admin/orders", label: "Orders" },
    { href: "/admin/users", label: "Artisans" },
    { href: "/admin/verifications", label: "Verifications" },
    { href: "/dashboard", label: "Seller Hub" },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="container-page flex h-16 items-center justify-between gap-8">
        <Link href="/admin" className="heading text-xl text-foreground whitespace-nowrap shrink-0">
          Handi Admin
        </Link>
        <nav className="hidden items-center gap-6 md:flex">
          {links.map((l) => {
            const active = l.href === "/admin" ? pathname === "/admin" : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "text-sm font-medium whitespace-nowrap shrink-0 transition-colors hover:text-foreground",
                  active ? "text-foreground underline underline-offset-4" : "text-secondary",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <Link href="/explore" className="btn btn-secondary h-9 px-4 text-sm">
          Back to site
        </Link>
      </div>
    </header>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  return pathname.startsWith("/admin") ? <AdminHeader /> : <MainHeader />;
}
