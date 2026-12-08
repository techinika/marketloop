"use client";

import Link from "next/link";

import { useSession } from "@/components/SessionContext";

/** Session-aware CTA on the homepage invitation card — avoids exposing Studio links to guests. */
export function SellerInviteCard() {
  const { user } = useSession();
  const isSeller = Boolean(user?.isSeller);

  return (
    <div className="rounded-xl border border-border bg-surface p-8">
      <h3 className="heading text-2xl text-foreground">
        Are you an artisan?
      </h3>
      <p className="mt-2 text-sm leading-6 text-secondary">
        Share your work with buyers everywhere. Upload photos, set your price, and start receiving orders right away.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/sell/new" className="btn btn-primary min-h-[44px]">
          {isSeller ? "Add a craft" : "Start selling"}
        </Link>
        {isSeller && (
          <Link href="/dashboard" className="btn btn-secondary min-h-[44px]">
            Open My Studio
          </Link>
        )}
      </div>
    </div>
  );
}
