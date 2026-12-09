import { Hono } from "hono";

import { firestoreFromEnv } from "../lib/firestore";
import { httpError } from "../lib/http";
import { asString, BadRequestError } from "../lib/validation";
import { authMiddleware } from "../middleware/auth";
import { collections, type User } from "../models";
import type { AppEnv } from "../types";

export const authRoutes = new Hono<AppEnv>();

const MAX_SAVED_DELIVERY_ADDRESS = 300;

function serializeAuthUser(
  user: { uid: string; email: string | null; name: string | null; picture: string | null },
  profile: User | null,
) {
  return {
    ...user,
    isAdmin: profile?.isAdmin === true,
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

  let savedDeliveryAddress: string | null;
  try {
    if (body.savedDeliveryAddress === undefined) {
      return httpError(c, 400, "savedDeliveryAddress is required");
    }
    if (body.savedDeliveryAddress === null) {
      savedDeliveryAddress = null;
    } else if (typeof body.savedDeliveryAddress === "string") {
      const trimmed = body.savedDeliveryAddress.trim();
      if (trimmed.length === 0) {
        savedDeliveryAddress = null;
      } else {
        savedDeliveryAddress = asString(
          trimmed,
          "savedDeliveryAddress",
          MAX_SAVED_DELIVERY_ADDRESS,
          1,
        );
      }
    } else {
      throw new BadRequestError("savedDeliveryAddress must be a string or null");
    }
  } catch (err) {
    if (err instanceof BadRequestError) return httpError(c, 400, err.message);
    throw err;
  }

  const db = firestoreFromEnv(c.env);
  const updated = await db.updateDoc<User>(`${collections.users}/${user.uid}`, {
    savedDeliveryAddress,
    updatedAt: new Date().toISOString(),
  });

  return c.json({
    user: serializeAuthUser(user, updated),
  });
});
