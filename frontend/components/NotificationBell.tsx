"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { useSession } from "@/components/SessionContext";
import { getLocalOrders } from "@/lib/localMarket";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notifications";
import type { Notification } from "@/types";

const POLL_MS = 30_000;
const LOCAL_READ_KEY = "handi_local_notif_read_v1";

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getReadIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_READ_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_READ_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore storage quota errors
  }
}

function BellIcon() {
  return (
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
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

/** Header bell: unread badge, visibility-aware polling, dropdown with mark-read navigation. */
export function NotificationBell() {
  const { user, firebaseUser } = useSession();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);

  const loadLocalNotifications = useCallback((): Notification[] => {
    const readIds = getReadIds();
    return getLocalOrders()
      .slice(0, 6)
      .map((order) => ({
        id: `local-${order.id}`,
        userId: user?.uid ?? "local",
        type: "order_paid",
        title:
          order.status === "delivered"
            ? `Order ${order.id} delivered`
            : `Order ${order.id} in escrow`,
        message: `${order.items[0]?.title ?? "Handcraft"} · ${order.status === "delivered" ? "Payment released" : "Protected by escrow"}`,
        isRead: readIds.has(`local-${order.id}`),
        createdAt: order.createdAt,
        relatedOrderId: order.id,
        relatedProductId: null,
      }));
  }, [user]);

  const refresh = useCallback(async () => {
    if (!user) return;
    if (!firebaseUser) {
      setLoadError(null);
      setNotifications(loadLocalNotifications());
      return;
    }
    try {
      const data = await fetchNotifications();
      setLoadError(null);
      setNotifications(data.notifications);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load notifications");
    }
  }, [user, firebaseUser, loadLocalNotifications]);

  useEffect(() => {
    const run = async () => {
      if (!user) {
        setNotifications([]);
        setOpen(false);
        return;
      }
      await refresh();
    };
    void run();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, POLL_MS);
    const onFocus = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user, refresh]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  const handleOpenItem = async (notification: Notification) => {
    if (!notification.isRead) {
      if (notification.id.startsWith("local-")) {
        const readIds = getReadIds();
        readIds.add(notification.id);
        saveReadIds(readIds);
      } else {
        try {
          await markNotificationRead(notification.id);
        } catch {
          // Non-fatal
        }
      }
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n)),
      );
    }
    setOpen(false);
    const target = notification.id.startsWith("local-")
      ? "/orders"
      : notification.relatedOrderId
        ? `/orders/${notification.relatedOrderId}`
        : notification.relatedProductId
          ? `/product/${notification.relatedProductId}`
          : null;
    if (target) router.push(target);
  };

  const handleMarkAll = async () => {
    if (firebaseUser) {
      try {
        await markAllNotificationsRead();
      } catch {
        // Non-fatal; local state still clears the badge.
      }
    }
    const readIds = getReadIds();
    for (const n of notifications) {
      if (n.id.startsWith("local-")) readIds.add(n.id);
    }
    saveReadIds(readIds);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  if (!user) return null;

  const unread = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-label={unread > 0 ? `${unread} unread notifications` : "Notifications"}
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex size-11 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
      >
        <BellIcon />
        {unread > 0 && (
          <span className="tabular-nums-price absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-80 overflow-hidden rounded-card bg-surface shadow-lifted ring-1 ring-border">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Notifications</p>
            {notifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="text-xs font-medium text-accent-strong hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          {loadError ? (
            <div className="space-y-2 px-4 py-6 text-center text-xs">
              <p className="font-medium text-danger">{loadError}</p>
              <button
                type="button"
                onClick={() => void refresh()}
                className="btn btn-secondary min-h-[34px] px-3 text-xs"
              >
                Retry
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-8 text-center">
              <span className="flex size-11 items-center justify-center rounded-full bg-surface-muted text-muted">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden="true">
                  <path d="M22 12h-6l-2 3h-4l-2-3H2" />
                  <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z" />
                </svg>
              </span>
              <p className="mt-3 text-sm font-medium text-foreground">You&apos;re all caught up</p>
              <p className="mt-1 text-xs text-muted">New activity will appear here.</p>
            </div>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void handleOpenItem(n)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-background ${
                      n.isRead ? "" : "bg-accent-soft"
                    }`}
                  >
                    <span
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        n.isRead ? "bg-border" : "bg-accent"
                      }`}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {n.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-4 text-secondary">
                        {n.message}
                      </span>
                      <span className="mt-1 block text-[11px] text-muted">
                        {formatTime(n.createdAt)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
