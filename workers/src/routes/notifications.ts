import { Hono } from "hono";

import { firestoreFromEnv } from "../lib/firestore";
import { httpError } from "../lib/http";
import { authMiddleware } from "../middleware/auth";
import { collections, type Notification } from "../models";
import type { AppEnv } from "../types";

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.use("*", authMiddleware);

/** GET /notifications — the caller's notifications, newest first, paginated. */
notificationRoutes.get("/", async (c) => {
  const user = c.get("user");
  const parsedPage = Number.parseInt(c.req.query("page") ?? "1", 10);
  const parsedPageSize = Number.parseInt(c.req.query("pageSize") ?? "20", 10);
  const page = Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1);
  const pageSize = Math.min(50, Math.max(1, Number.isFinite(parsedPageSize) ? parsedPageSize : 20));

  const db = firestoreFromEnv(c.env);
  const notifications = await db.queryCollection<Notification>(collections.notifications, {
    filters: [{ field: "userId", op: "==", value: user.uid }],
    orderBy: { field: "createdAt", direction: "DESCENDING" },
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });

  return c.json({ notifications, page, pageSize });
});

/** POST /notifications/read-all — marks every unread notification as read. */
notificationRoutes.post("/read-all", async (c) => {
  const user = c.get("user");
  const db = firestoreFromEnv(c.env);
  const unread = await db.queryCollection<Notification>(collections.notifications, {
    filters: [
      { field: "userId", op: "==", value: user.uid },
      { field: "isRead", op: "==", value: false },
    ],
  });

  const now = new Date().toISOString();
  await Promise.all(
    unread.map((notification) =>
      db.updateDoc<Notification>(`${collections.notifications}/${notification.id}`, {
        isRead: true,
        updatedAt: now,
      }),
    ),
  );
  return c.json({ updated: unread.length });
});

/** POST /notifications/:id/read — marks a single notification as read (own only). */
notificationRoutes.post("/:id/read", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  if (!id) return httpError(c, 400, "Missing notification id");

  const db = firestoreFromEnv(c.env);
  const notification = await db.getDoc<Notification>(`${collections.notifications}/${id}`);
  if (!notification) return httpError(c, 404, "Notification not found");
  if (notification.userId !== user.uid) {
    return httpError(c, 403, "You can only mark your own notifications as read");
  }

  const updated = await db.updateDoc<Notification>(`${collections.notifications}/${id}`, {
    isRead: true,
  });
  return c.json({ notification: updated });
});
