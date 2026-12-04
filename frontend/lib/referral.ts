/** Referral links stay off until NEXT_PUBLIC_REFERRALS_ENABLED=true. */
export const REFERRALS_ENABLED = process.env.NEXT_PUBLIC_REFERRALS_ENABLED === "true";

export const REF_STORAGE_KEY = "learnit:referral";
export type StoredReferral = { ref?: string; source?: string };

/** The invite link for a code. Uses the public site when it is set, so links open the landing page. */
export const inviteLink = (code: string) => `${process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "")}/?ref=${encodeURIComponent(code)}`;

/** The same invite, but on the app subdomain, so the person lands straight in the app. The Dataroom hands these to agents. */
export const appInviteLink = (code: string) => `${process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "")}/?ref=${encodeURIComponent(code)}`;

/** What a person typed or pasted in the invite code box, as a code: a whole invite link works too. */
export function cleanRefInput(raw: string): string {
  const m = /[?&]ref=([^&#\s]+)/i.exec(raw);
  const v = m ? decodeURIComponent(m[1]) : raw;
  return v.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
}

/** The code and community tag this browser arrived with, if any. */
export function storedReferral(): StoredReferral {
  try { return JSON.parse(localStorage.getItem(REF_STORAGE_KEY) ?? "{}") ?? {}; } catch { return {}; }
}
export const clearStoredReferral = () => { try { localStorage.removeItem(REF_STORAGE_KEY); } catch { /* ignore */ } };
