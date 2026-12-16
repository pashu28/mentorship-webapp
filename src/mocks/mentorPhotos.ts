// Mentor photos are served from /public/mentors so they work offline and on
// GitHub Pages (BASE_URL includes the repo sub-path there).
const BASE = import.meta.env.BASE_URL;

const MENTOR_SLUGS: Record<string, string> = {
  "Sarah Chen": "sarah-chen",
  "Marcus Williams": "marcus-williams",
  "Priya Sharma": "priya-sharma",
  "James Okafor": "james-okafor",
  "Yuki Tanaka": "yuki-tanaka",
  "Carlos Rivera": "carlos-rivera",
  "Amara Osei": "amara-osei",
  "Daniel Park": "daniel-park",
  "Fatima Al-Hassan": "fatima-al-hassan",
};

// Landscape "on a video call" shots, used as the mentor's feed in the video room
const MENTOR_VIDEO_SLUGS: Record<string, string> = {
  "Sarah Chen": "sarah-chen-video",
};

export const DEFAULT_MENTOR_PHOTO = `${BASE}mentors/default.svg`;

function normalizeName(name?: string | null): string {
  return (name ?? "").replace(/^Dr\.?\s+/i, "").trim();
}

/**
 * Headshot for a mentor, looked up by name. A stored URL is used only when the
 * name is unknown and the URL is still usable (older bookings saved readdy.ai
 * links that no longer load).
 */
export function mentorPhoto(name?: string | null, storedUrl?: string | null): string {
  const slug = MENTOR_SLUGS[normalizeName(name)];
  if (slug) return `${BASE}mentors/${slug}.jpg`;
  if (storedUrl && !storedUrl.includes("readdy.ai")) return storedUrl;
  return DEFAULT_MENTOR_PHOTO;
}

/** Full-frame image shown as the mentor's camera feed in the video room. */
export function mentorVideoPhoto(name?: string | null): string {
  const slug = MENTOR_VIDEO_SLUGS[normalizeName(name)];
  if (slug) return `${BASE}mentors/${slug}.jpg`;
  return mentorPhoto(name);
}
