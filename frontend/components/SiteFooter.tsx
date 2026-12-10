"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { HandiLogo } from "@/components/BrandMark";

const LINK_GROUPS: Array<{ title: string; links: Array<{ label: string; href: string }> }> = [
  {
    title: "Marketplace",
    links: [
      { label: "Discover crafts", href: "/explore" },
      { label: "Artisan studios", href: "/artisan" },
      { label: "My orders", href: "/orders" },
    ],
  },
  {
    title: "For Makers",
    links: [
      { label: "Open your studio", href: "/sell/new" },
      { label: "Artisan workspace", href: "/dashboard" },
      { label: "Public portfolios", href: "/artisan" },
    ],
  },
  {
    title: "Information",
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
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(3,1fr)]">
        <div>
          <Link href="/" className="heading inline-flex items-center gap-2.5 text-xl text-foreground">
            <HandiLogo size={24} />
            <span>Handi</span>
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-6 text-secondary">
            Authentic African handcrafts — woven, carved, and glazed by named makers, with escrow protection on every order.
          </p>
        </div>

        {LINK_GROUPS.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <h3 className="eyebrow">{group.title}</h3>
            <ul className="mt-3.5 space-y-2.5">
              {group.links.map((link) => (
                <li key={`${group.title}-${link.label}`}>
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
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <span>MTN MoMo · Airtel Money · Card</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
