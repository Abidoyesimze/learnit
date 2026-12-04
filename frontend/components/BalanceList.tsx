"use client";
import { formatEther } from "viem";
import { fmtGD } from "@learnit/backend/format";
import { useBalances } from "@/lib/useBalances";
import { CeloIcon, GdIcon } from "./TokenIcons";
import { Sk } from "./Skeletons";

const celoText = (wei: bigint) => {
  const n = Number(formatEther(wei));
  return n.toLocaleString("en", { maximumFractionDigits: n >= 100 ? 2 : 4, minimumFractionDigits: n === 0 ? 0 : 2 });
};

/**
 * The wallet's two tokens as plain rows, the way wallet apps list them: icon, name and symbol on the left, amount on the right.
 * No card around them. A balance that could not be read shows a dash instead of a wrong zero.
 */
export function BalanceList() {
  const { data, isPending } = useBalances();
  const rows = [
    { key: "gd", Icon: GdIcon, name: "GoodDollar", symbol: "G$", value: data?.gd === undefined ? null : fmtGD(data.gd) },
    { key: "celo", Icon: CeloIcon, name: "Celo", symbol: "CELO", value: data?.celo === undefined ? null : celoText(data.celo) },
  ];
  return (
    <section aria-label="Balance">
      <h2 className="text-eyebrow uppercase text-muted">Balance</h2>
      <ul className="mt-1 divide-y divide-line">
        {rows.map(({ key, Icon, name, symbol, value }) => (
          <li key={key} className="flex items-center gap-3 py-3">
            <Icon size={36} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[15px] font-semibold text-ink">{name}</p>
              <p className="text-sm text-muted">{symbol}</p>
            </div>
            {isPending ? <Sk className="h-6 w-20 rounded-md" /> : <p className="tabular text-xl font-semibold tracking-[-0.02em] text-ink">{value ?? "—"}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
