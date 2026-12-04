"use client";
import { useEffect, useState } from "react";
import { formatEther, formatUnits } from "viem";
import { fmtGD } from "@learnit/backend/format";
import { fmtUsd } from "@learnit/backend/prices";
import { useBalances } from "@/lib/useBalances";
import { usePrices } from "@/lib/usePrices";
import { CeloIcon, GdIcon } from "./TokenIcons";
import { Eye, EyeOff } from "./icons";
import { Sk } from "./Skeletons";

const KEY = "learnit.balance-hidden";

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
  const { data: prices } = usePrices();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { try { setHidden(localStorage.getItem(KEY) === "1"); } catch { /* private window: show it */ } }, []);
  const toggle = () => setHidden((h) => { const n = !h; try { localStorage.setItem(KEY, n ? "1" : "0"); } catch { /* ignore */ } return n; });
  const rows = [
    { key: "gd", Icon: GdIcon, name: "GoodDollar", symbol: "G$", value: data?.gd === undefined ? null : fmtGD(data.gd), usd: data?.gd === undefined ? null : fmtUsd(Number(formatUnits(data.gd, 18)), prices?.gd ?? null) },
    { key: "celo", Icon: CeloIcon, name: "Celo", symbol: "CELO", value: data?.celo === undefined ? null : celoText(data.celo), usd: data?.celo === undefined ? null : fmtUsd(Number(formatEther(data.celo)), prices?.celo ?? null) },
  ];
  return (
    <section aria-label="Balance">
      <div className="flex items-center gap-1">
        <h2 className="text-eyebrow uppercase text-muted">Balance</h2>
        <button type="button" onClick={toggle} aria-pressed={hidden} aria-label={hidden ? "Show balance" : "Hide balance"} title={hidden ? "Show balance" : "Hide balance"}
          className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors duration-100 hover:bg-sunken hover:text-ink active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15">
          {hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      </div>
      <ul className="divide-y divide-line">
        {rows.map(({ key, Icon, name, symbol, value, usd }) => (
          <li key={key} className="flex items-center gap-2.5 py-2">
            <Icon size={26} />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{name} <span className="ml-1 font-normal text-muted">{symbol}</span></p>
            {isPending ? <Sk className="h-5 w-16 rounded-md" /> : <p className="tabular text-right text-[15px] font-semibold tracking-[-0.01em] text-ink">{hidden ? "••••" : value ?? "—"}{!hidden && usd && <span className="ml-2 text-sm font-normal text-muted">≈ {usd}</span>}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
