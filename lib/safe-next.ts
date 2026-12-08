/**
 * Returns `value` only if it is a same-origin relative path ("/join/abc"),
 * otherwise `fallback`. Every `?next=` param and every auth redirect must go
 * through this: an unchecked `next` is an open redirect (e.g.
 * `/sign-in?next=https://evil.example` bouncing a freshly signed-in user
 * off-site, or `//evil.example`, which browsers treat as protocol-relative).
 */
export function safeNextPath(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  for (const candidate of [value, decoded]) {
    if (!candidate.startsWith("/")) return fallback;
    if (candidate.startsWith("//") || candidate.startsWith("/\\")) return fallback;
  }
  return value;
}
