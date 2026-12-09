/**
 * Small hand-rolled request validators (deliberately no zod dependency).
 * They throw `BadRequestError`, which route handlers catch and translate into
 * 400 responses via `httpError`.
 */

export class BadRequestError extends Error {}

export function asString(value: unknown, label: string, max: number, min = 1): string {
  if (typeof value !== "string" || value.length < min || value.length > max) {
    throw new BadRequestError(`${label} must be a string of ${min}-${max} characters`);
  }
  return value;
}

export function asBoolean(value: unknown, label: string, fallback?: boolean): boolean {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== "boolean") throw new BadRequestError(`${label} must be a boolean`);
  return value;
}

export function asNumber(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new BadRequestError(`${label} must be a number between ${min} and ${max}`);
  }
  return value;
}

export function asOneOf<T extends string>(
  value: unknown,
  label: string,
  allowed: readonly T[],
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new BadRequestError(`${label} is not supported: ${String(value)}`);
  }
  return value as T;
}

/**
 * Defense-in-depth server sanitizer for rich-text fields (descriptions, studio
 * bios, custom order notes). Strips active HTML elements (`<script>`,
 * `<iframe>`, `<object>`, `<embed>`, `<style>`, `<svg>`, `<math>`, `<link>`,
 * `<meta>`, `<base>`, `<form>`), inline `on*=` event handlers, and unsafe URL
 * schemes (`javascript:`, `vbscript:`, `data:`).
 */
export function sanitizeRichHtml(html: string): string {
  return html
    .replace(/<(script|iframe|object|embed|style|svg|math|form)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(script|iframe|object|embed|style|svg|math|link|meta|base|form)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /\s+(href|src|xlink:href|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      (_match, attr: string, dq?: string, sq?: string, bare?: string) => {
        const raw = (dq ?? sq ?? bare ?? "").trim();
        const normalized = raw.replace(/[\u0000-\u001F\u007F\s]+/g, "").toLowerCase();
        if (
          normalized.startsWith("http://") ||
          normalized.startsWith("https://") ||
          normalized.startsWith("mailto:") ||
          normalized.startsWith("/")
        ) {
          const escaped = raw.replace(/"/g, "&quot;");
          return ` ${attr.toLowerCase()}="${escaped}"`;
        }
        return "";
      },
    )
    .trim();
}

/** Plain-text view of rich HTML for empty-content checks. */
export function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}
