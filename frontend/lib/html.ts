/**
 * Zero-dependency, SSR-safe HTML sanitizer & plain-text extractor.
 *
 * Runs identically in Node serverless functions, Edge workers, and the browser
 * without pulling `jsdom` into Next.js server bundles. The allowlist mirrors
 * what the rich-text editor can emit (Tiptap StarterKit + Link): text
 * formatting, lists, headings, quotes, code blocks, and safe links.
 */

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "s",
  "strike",
  "del",
  "u",
  "mark",
  "code",
  "pre",
  "blockquote",
  "ol",
  "ul",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "a",
  "span",
  "sub",
  "sup",
]);

const VOID_TAGS = new Set(["br", "hr"]);

const BLOCKED_SELF_CLOSING_RE =
  /<\s*(script|style|iframe|object|embed|svg|math|form|textarea|noscript|template|title)\b[^>]*\/\s*>/gi;
const BLOCKED_CONTENT_RE =
  /<\s*(script|style|iframe|object|embed|svg|math|form|textarea|noscript|template|title)\b[^>]*>[\s\S]*?(?:<\s*\/\s*\1\s*>|$)/gi;
const BLOCKED_OPEN_RE =
  /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|form|textarea|noscript|template|title)\b[^>]*\/?>/gi;

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&#(\d+);?/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&colon;/gi, ":")
    .replace(/&amp;/gi, "&");
}

function isSafeHref(raw: string): boolean {
  const decoded = decodeBasicEntities(raw);
  const normalized = decoded.replace(/[\u0000-\u001F\u007F\s]+/g, "").toLowerCase();
  return (
    normalized.startsWith("https://") ||
    normalized.startsWith("http://") ||
    normalized.startsWith("mailto:") ||
    (normalized.startsWith("/") && !normalized.startsWith("//"))
  );
}

function sanitizeAttributes(tag: string, rawAttrs: string): string {
  if (!rawAttrs || !rawAttrs.trim()) return "";

  const attrRe =
    /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const kept: string[] = [];
  let hasBlankTarget = false;
  let relValue = "";

  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(rawAttrs)) !== null) {
    const name = (match[1] ?? "").toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4] ?? "";

    if (name === "title" && rawVal) {
      kept.push(`title="${escapeAttr(rawVal)}"`);
      continue;
    }

    if (tag === "ol" && name === "start" && /^\d{1,6}$/.test(rawVal)) {
      kept.push(`start="${rawVal}"`);
      continue;
    }

    if (tag === "a") {
      if (name === "href" && isSafeHref(rawVal)) {
        kept.push(`href="${escapeAttr(rawVal.trim())}"`);
      } else if (name === "target" && (rawVal === "_blank" || rawVal === "_self")) {
        if (rawVal === "_blank") hasBlankTarget = true;
        kept.push(`target="${rawVal}"`);
      } else if (name === "rel") {
        const safeTokens = rawVal
          .toLowerCase()
          .split(/\s+/)
          .filter((token) => token === "noopener" || token === "noreferrer" || token === "nofollow");
        if (safeTokens.length > 0) relValue = safeTokens.join(" ");
      }
    }
  }

  if (tag === "a") {
    if (hasBlankTarget) {
      const tokens = new Set(relValue ? relValue.split(" ") : []);
      tokens.add("noopener");
      tokens.add("noreferrer");
      kept.push(`rel="${Array.from(tokens).join(" ")}"`);
    } else if (relValue) {
      kept.push(`rel="${relValue}"`);
    }
  }

  return kept.length > 0 ? ` ${kept.join(" ")}` : "";
}

export function sanitizeDescription(html: string): string {
  if (!html) return "";

  // Strip HTML comments and any active/executable elements together with their contents.
  let cleaned = html.replace(/<!--[\s\S]*?-->/g, "");
  let previous = "";
  while (cleaned !== previous) {
    previous = cleaned;
    cleaned = cleaned
      .replace(BLOCKED_SELF_CLOSING_RE, "")
      .replace(BLOCKED_CONTENT_RE, "")
      .replace(BLOCKED_OPEN_RE, "");
  }

  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+(?:[^>"']|"[^"]*"|'[^']*')*)?)\s*(\/?)>/g;
  return cleaned
    .replace(tagRe, (_full, closing: string, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return "";
      if (closing) {
        return VOID_TAGS.has(tag) ? "" : `</${tag}>`;
      }
      if (VOID_TAGS.has(tag)) {
        return `<${tag}>`;
      }
      return `<${tag}${sanitizeAttributes(tag, rawAttrs)}>`;
    })
    .trim();
}

/**
 * Plain-text view of an HTML description (meta tags, search snippets, empty
 * checks). Strips markup and decodes common entities, keeping whitespace
 * readable.
 */
export function stripHtml(html: string): string {
  if (!html) return "";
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