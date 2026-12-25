/**
 * Avatars live in the private `avatars` bucket. The database stores only the
 * storage path; browsers load the image from our own route, which checks the
 * viewer's session on every request. There is no shareable bearer URL.
 *
 * The path changes on every upload, so it doubles as a cache-busting version.
 */
export function avatarSrc(userId: string, storedPath: string | null | undefined): string | null {
  if (!storedPath) return null;
  return `/api/avatars/${userId}?v=${encodeURIComponent(storedPath)}`;
}
