/**
 * What Rhythm's page (the server's /embed/rhythm, in a web view) tells the
 * app. It runs the whole story itself; the app only closes it, shares the
 * card it draws, and gets it a fresh ticket if the old one runs out.
 */
export type RhythmMessage = { type: "ready" } | { type: "close" } | { type: "share"; image: string; year: number } | { type: "expired" };

export function parseRhythmMessage(data: string): RhythmMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const { type, image, year } = m as Record<string, unknown>;
  switch (type) {
    case "ready":
    case "close":
    case "expired":
      return { type };
    case "share":
      return typeof image === "string" && image.length > 0 && typeof year === "number" ? { type, image, year } : null;
    default:
      return null;
  }
}

/** Which year's Rhythm to open: in January it's still last year's story. */
export function rhythmYear(now = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/** Pages the web view may load itself: Rhythm on the signed-in server. Anything else opens outside. */
export function staysInRhythm(url: string, origin: string): boolean {
  if (url === "about:blank") return true;
  try {
    const u = new URL(url);
    return u.origin === new URL(origin).origin && (u.pathname.startsWith("/embed/") || u.pathname.startsWith("/_next/"));
  } catch {
    return false;
  }
}
