import type { Env } from "../types";

function isSafeUserUploadKey(key: unknown, ownerUid?: string): key is string {
  if (typeof key !== "string" || key.length === 0) return false;
  if (key.startsWith("http://") || key.startsWith("https://")) return false;
  if (key.includes("..") || key.includes("\\")) return false;
  const requiredPrefix = ownerUid ? `uploads/${ownerUid}/` : "uploads/";
  return key.startsWith(requiredPrefix);
}

/**
 * Finds keys present in `previousKeys` that are no longer referenced by `nextKeys`.
 */
export function diffRemovedMediaKeys(
  previousKeys: Array<string | null | undefined>,
  nextKeys: Array<string | null | undefined>,
  ownerUid?: string,
): string[] {
  const retained = new Set(nextKeys.filter((k): k is string => typeof k === "string" && k.length > 0));
  const out = new Set<string>();
  for (const prev of previousKeys) {
    if (!isSafeUserUploadKey(prev, ownerUid)) continue;
    if (!retained.has(prev)) out.add(prev);
  }
  return [...out];
}

/**
 * Best-effort cleanup of replaced or orphaned media objects in R2.
 * Never throws so database mutations stay consistent.
 */
export async function deleteR2Keys(
  env: Env,
  keys: Array<string | null | undefined>,
  ownerUid?: string,
): Promise<void> {
  const bucket = env.IMAGES;
  if (!bucket || typeof bucket.delete !== "function") return;

  const unique = [...new Set(keys.filter((k): k is string => isSafeUserUploadKey(k, ownerUid)))];
  if (unique.length === 0) return;

  await Promise.allSettled(
    unique.map((key) =>
      bucket.delete(key).catch((err) => {
        console.warn(`R2 cleanup failed for ${key}:`, err);
      }),
    ),
  );
}
