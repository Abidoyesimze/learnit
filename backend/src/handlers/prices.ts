import { getPrices } from "../prices";

/** Public token prices in dollars. Not user data, so no sign-in; the CDN may keep a real answer for a few minutes, but never an empty one. */
export async function GET() {
  const p = await getPrices();
  const empty = p.celo === null && p.gd === null;
  return Response.json(p, { headers: { "Cache-Control": empty ? "no-store" : "public, max-age=60, s-maxage=300" } });
}
