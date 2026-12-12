import { requireUser, authFail } from "../auth";
import { configureGoodCash, goodcash } from "../goodcash";

/** This person's past cash outs, so they can see them in the app instead of needing GoodCash's own page.
 *  Server-only: listCashOuts needs the secret key, which a browser must never hold. */
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    if (!configureGoodCash()) return Response.json({ cashOuts: [] });
    const page = await goodcash().listCashOuts({ wallet: user.wallet, limit: 20 });
    return Response.json({ cashOuts: page.data });
  } catch (e) { return authFail(e); }
}
