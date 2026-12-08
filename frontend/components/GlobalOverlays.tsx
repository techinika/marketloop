"use client";

import dynamic from "next/dynamic";

import { useCart } from "@/components/CartContext";
import { useSession } from "@/components/SessionContext";

const CartDrawer = dynamic(
  () => import("@/components/CartDrawer").then((m) => m.CartDrawer),
  { ssr: false },
);

const AuthSheet = dynamic(
  () => import("@/components/AuthSheet").then((m) => m.AuthSheet),
  { ssr: false },
);

/** Lazily mounts slide-over overlays only when opened to keep initial storefront JS lean. */
export function GlobalOverlays() {
  const { isOpen } = useCart();
  const { authSheetOpen } = useSession();

  return (
    <>
      {isOpen && <CartDrawer />}
      {authSheetOpen && <AuthSheet />}
    </>
  );
}
