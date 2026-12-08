import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Fraunces, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { ToastProvider } from "@/components/ui/Toast";
import { SessionProvider } from "@/components/SessionContext";
import { BottomNav } from "@/components/BottomNav";
import { CartProvider } from "@/components/CartContext";
import { GlobalOverlays } from "@/components/GlobalOverlays";
import { siteUrl } from "@/lib/env";
import { organizationSchema } from "@/lib/seo";
import "@/styles/globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz", "SOFT", "WONK"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Handi — African Handcrafts Direct From Artisans",
    template: "%s — Handi",
  },
  description:
    "Discover authentic African handcrafts — woven baskets, Imigongo art, wood carvings, and beadwork. Shop directly from artisans with escrow protection.",
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  openGraph: {
    siteName: "Handi",
    title: "Handi — African Handcrafts Direct From Artisans",
    description:
      "Discover baskets, Imigongo art, wood carvings, and beadwork directly from African artisans.",
    type: "website",
    url: "/",
    locale: "en_RW",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Handi — African Handcrafts",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Handi — African Handcrafts Direct From Artisans",
    description:
      "Discover authentic baskets, carvings, textiles, and art — straight from the maker.",
    images: ["/twitter-image"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
  themeColor: "#FAF8F5",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-RW"
      className={`${plusJakarta.variable} ${fraunces.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <JsonLd data={organizationSchema()} />
        <ToastProvider>
          <SessionProvider>
            <CartProvider>
              <SiteHeader />
              <main className="flex flex-1 flex-col">{children}</main>
              <SiteFooter />
              <BottomNav />
              <GlobalOverlays />
            </CartProvider>
          </SessionProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
