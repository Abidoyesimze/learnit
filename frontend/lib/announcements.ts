import type { Notice } from "./useNotifications";

/**
 * Messages for everyone, shown at the top of the bell until they expire. To post one, add it here and ship.
 * `from` and `until` are UTC dates (YYYY-MM-DD, `until` is the last day it shows). Whether a person has read it is kept on their device.
 * Keep the list short: remove a message once it has expired.
 */
export type Announcement = Omit<Notice, "id"> & { id: string; from: string; until: string };

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "lesson-2026-12-18", from: "2026-12-18", until: "2026-12-19",
    art: "flame", title: "Take today's lesson", body: "Ten minutes keeps your streak alive and your G$ coming.",
    cta: { label: "Start a lesson", href: "/learn" },
  },
];

/** The announcements that apply on this UTC day. */
export const activeAnnouncements = (now = new Date()): Notice[] => {
  const day = now.toISOString().slice(0, 10);
  return ANNOUNCEMENTS.filter((a) => a.from <= day && day <= a.until).map(({ from: _f, until: _u, id, ...rest }) => ({ ...rest, id: `ann:${id}` }));
};
