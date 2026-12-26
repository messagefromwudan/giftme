// Video links for QR messages: a video too big for the 50 MB upload limit can live at YouTube
// (Unlisted) or Vimeo, and the message page embeds it. Only the team can add one (admin).
//
// The link is parsed strictly and only its parts are stored: provider, video id and, for private
// Vimeo videos, the privacy hash. The embed address is always rebuilt from those parts, so what
// ends up in the page's <iframe src> can never be anything the person typed.

export type VideoProvider = "youtube" | "vimeo";
export type VideoRef = { provider: VideoProvider; id: string; hash?: string };

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"]);
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^[0-9]{6,12}$/;
const VIMEO_HASH = /^[A-Fa-f0-9]{8,16}$/;

/** Hosts the message page may frame (also used for the Content-Security-Policy `frame-src`). */
export const VIDEO_FRAME_ORIGINS = ["https://www.youtube-nocookie.com", "https://player.vimeo.com"] as const;

const MAX_LINK_LENGTH = 300;

/** The non-empty path segments: "/embed/abc/" → ["embed", "abc"]. */
const segments = (pathname: string) => pathname.split("/").filter(Boolean);

function youtube(u: URL): VideoRef | null {
  const parts = segments(u.pathname);
  let id: string | undefined;
  if (u.hostname.endsWith("youtu.be")) {
    if (parts.length === 1) id = parts[0];
  } else if (parts.length === 1 && parts[0] === "watch") {
    id = u.searchParams.get("v") ?? undefined;
  } else if (parts.length === 2 && ["embed", "shorts", "live", "v"].includes(parts[0])) {
    id = parts[1];
  }
  return id && YOUTUBE_ID.test(id) ? { provider: "youtube", id } : null;
}

function vimeo(u: URL): VideoRef | null {
  const parts = segments(u.pathname);
  let id: string | undefined;
  let hash: string | undefined;
  if (u.hostname === "player.vimeo.com") {
    // https://player.vimeo.com/video/123456789?h=abcdef1234
    if (parts.length === 2 && parts[0] === "video") {
      id = parts[1];
      hash = u.searchParams.get("h") ?? undefined;
    }
  } else if (parts.length === 1) {
    // https://vimeo.com/123456789
    id = parts[0];
    hash = u.searchParams.get("h") ?? undefined;
  } else if (parts.length === 2) {
    // https://vimeo.com/123456789/abcdef1234 (unlisted videos)
    [id, hash] = parts;
  }
  if (!id || !VIMEO_ID.test(id)) return null;
  if (hash !== undefined && !VIMEO_HASH.test(hash)) return null;
  return { provider: "vimeo", id, ...(hash ? { hash } : {}) };
}

/**
 * Accepts only https links to YouTube (youtube.com, youtu.be) and Vimeo. Anything else (other
 * hosts, other schemes, credentials, ports, look-alike domains, malformed ids) returns null.
 */
export function parseVideoLink(input: string): VideoRef | null {
  const raw = input.trim();
  if (!raw || raw.length > MAX_LINK_LENGTH || /[\s\u0000-\u001F\u007F]/.test(raw)) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (YOUTUBE_HOSTS.has(host)) return youtube(u);
  if (VIMEO_HOSTS.has(host)) return vimeo(u);
  return null;
}

/** Re-checks parts read back from the database before they are used to build an address. */
export function isValidVideoRef(v: { provider?: string; id?: string; hash?: string }): v is VideoRef {
  if (v.provider === "youtube") return YOUTUBE_ID.test(v.id ?? "") && v.hash === undefined;
  if (v.provider === "vimeo") return VIMEO_ID.test(v.id ?? "") && (v.hash === undefined || VIMEO_HASH.test(v.hash));
  return false;
}

/**
 * The privacy-friendly player address: youtube-nocookie.com for YouTube, and Vimeo's player with
 * do-not-track on (Vimeo has no separate cookie-less domain).
 */
export function embedUrl(v: VideoRef): string {
  if (v.provider === "youtube") {
    return `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&playsinline=1`;
  }
  return `https://player.vimeo.com/video/${v.id}?${v.hash ? `h=${v.hash}&` : ""}dnt=1`;
}

export const providerName = (p: VideoProvider) => (p === "youtube" ? "YouTube" : "Vimeo");
