import { Hono } from "hono";

import { firestoreFromEnv } from "../lib/firestore";
import { httpError } from "../lib/http";
import { asString, BadRequestError } from "../lib/validation";
import { authMiddleware } from "../middleware/auth";
import { collections, type User } from "../models";
import type { AppEnv } from "../types";

export const authRoutes = new Hono<AppEnv>();

const MAX_SAVED_DELIVERY_ADDRESS = 300;
const MAX_DISPLAY_NAME = 80;

function serializeAuthUser(
  user: { uid: string; email: string | null; name: string | null; picture: string | null },
  profile: User | null,
) {
  return {
    ...user,
    name: profile?.name ?? user.name ?? null,
    isAdmin: profile?.isAdmin === true,
    isSeller:
      profile?.isSeller === true ||
      profile?.isAdmin === true ||
      Boolean(profile?.storeName),
    storeName: profile?.storeName ?? null,
    phone: profile?.phone ?? null,
    savedDeliveryAddress: profile?.savedDeliveryAddress ?? null,
    phoneVerifiedAt: profile?.phoneVerifiedAt ?? null,
    verificationStatus: profile?.verificationStatus ?? "unverified",
    idDocumentType: profile?.idDocumentType ?? null,
    verificationNote: profile?.verificationNote ?? null,
  };
}

authRoutes.get("/", (c) =>
  c.json({ module: "auth", message: "Auth endpoints coming soon" }),
);

authRoutes.use("/me", authMiddleware);
authRoutes.get("/me", async (c) => {
  const user = c.get("user");
  const db = firestoreFromEnv(c.env);
  const profile = await db.getDoc<User>(`${collections.users}/${user.uid}`);
  return c.json({
    user: serializeAuthUser(user, profile),
  });
});

authRoutes.patch("/me", async (c) => {
  const user = c.get("user");

  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return httpError(c, 400, "Invalid JSON body");
  }

  if (body.isAdmin !== undefined) {
    return httpError(c, 403, "Admin access cannot be granted from self-service profile updates");
  }

  const updates: Partial<User> = {};
  try {
    if (body.savedDeliveryAddress !== undefined) {
      if (body.savedDeliveryAddress === null) {
        updates.savedDeliveryAddress = null;
      } else if (typeof body.savedDeliveryAddress === "string") {
        const trimmed = body.savedDeliveryAddress.trim();
        updates.savedDeliveryAddress =
          trimmed.length === 0
            ? null
            : asString(trimmed, "savedDeliveryAddress", MAX_SAVED_DELIVERY_ADDRESS, 1);
      } else {
        throw new BadRequestError("savedDeliveryAddress must be a string or null");
      }
    }

    if (body.name !== undefined) {
      if (typeof body.name !== "string") {
        throw new BadRequestError("name must be a string");
      }
      const trimmedName = body.name.trim();
      if (trimmedName.length < 1 || trimmedName.length > MAX_DISPLAY_NAME) {
        throw new BadRequestError(`name must be 1-${MAX_DISPLAY_NAME} characters`);
      }
      updates.name = trimmedName;
    }

    if (body.isSeller !== undefined) {
      if (typeof body.isSeller !== "boolean") {
        throw new BadRequestError("isSeller must be a boolean");
      }
      updates.isSeller = body.isSeller;
    }

    if (Object.keys(updates).length === 0) {
      return httpError(
        c,
        400,
        "At least one field (name, isSeller, savedDeliveryAddress) is required",
      );
    }
  } catch (err) {
    if (err instanceof BadRequestError) return httpError(c, 400, err.message);
    throw err;
  }

  const db = firestoreFromEnv(c.env);
  const updated = await db.updateDoc<User>(`${collections.users}/${user.uid}`, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });

  return c.json({
    user: serializeAuthUser(user, updated),
  });
});
