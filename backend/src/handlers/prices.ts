import { getPrices } from "../prices";

/** Public token prices in dollars. Not user data, so no sign-in; the CDN may keep it for a few minutes. */
export async function GET() {
  return Response.json(await getPrices(), { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
