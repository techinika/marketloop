"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINK_GROUPS: Array<{ title: string; links: Array<{ label: string; href: string }> }> = [
  {
    title: "Shop",
    links: [
      { label: "Discover crafts", href: "/explore" },
      { label: "Artisan studios", href: "/artisan" },
      { label: "My purchases", href: "/dashboard?tab=purchases" },
    ],
  },
  {
    title: "Sell",
    links: [
      { label: "Seller Studio", href: "/dashboard" },
      { label: "List a handcraft", href: "/sell/new" },
      { label: "My listings", href: "/sell/my-listings" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "About Handi", href: "/about" },
      { label: "FAQ", href: "/faq" },
      { label: "Shipping & returns", href: "/shipping" },
      { label: "Contact", href: "/contact" },
    ],
  },
];

function isWorkspaceRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/sell") ||
    pathname.startsWith("/wallet")
  );
}

export function SiteFooter() {
  const pathname = usePathname();
  if (isWorkspaceRoute(pathname)) return null;

  return (
    <footer className="mt-auto border-t border-border bg-surface pb-20 lg:pb-0">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <span className="heading text-xl text-foreground">Handi</span>
          <p className="mt-3 max-w-xs text-sm leading-6 text-secondary">
            Authentic African handcrafts — woven, carved, and painted by named artisans,
            with escrow protection on every order.
          </p>
        </div>

        {LINK_GROUPS.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <h3 className="text-xs font-semibold tracking-wide text-muted">{group.title}</h3>
            <ul className="mt-3 space-y-2.5">
              {group.links.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm text-secondary transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-border">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} Handi. Handmade in Africa.</p>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <span>MTN MoMo, Airtel Money &amp; Card</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
