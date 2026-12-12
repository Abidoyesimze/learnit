// One-time: tell GoodCash where to send cash-out status events. Run again later only if the URL changes.
//   npx tsx --env-file=.env scripts/register-goodcash-webhook.mts
// Prints a whsec_... secret ONCE - save it as GOODCASH_WEBHOOK_SECRET (local .env and Vercel) right away.
// Run this only after the /api/webhooks/goodcash route is actually deployed, or GoodCash will register a URL
// that 404s until it is.
const key = process.env.GOODCASH_SECRET_KEY;
if (!key) throw new Error("GOODCASH_SECRET_KEY is not set");
const base = process.env.NEXT_PUBLIC_APP_URL || "https://app.uselearnit.xyz";
const url = `${base.replace(/\/$/, "")}/api/webhooks/goodcash`;

const res = await fetch("https://api.goodcash.xyz/v1/webhooks", {
  method: "PUT",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({ url }),
});
const body = await res.json();
if (!res.ok) throw new Error(`GoodCash rejected the webhook registration: ${JSON.stringify(body)}`);
console.log("Registered webhook:", url);
console.log("Secret (save this now, it is not shown again):", body.secret);
