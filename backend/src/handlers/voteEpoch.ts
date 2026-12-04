import { isAddress } from "viem";
import { epoch2Voters } from "../voteEpoch";

/** Has this wallet voted on the Flow Council since epoch 2 opened? Public chain data. voted is null when it could not be checked. */
export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address") ?? "";
  if (!isAddress(address)) return Response.json({ error: "Bad address" }, { status: 400 });
  try {
    const voted = (await epoch2Voters()).has(address.toLowerCase());
    return Response.json({ voted }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("vote epoch", e);
    return Response.json({ voted: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
