"use client";
import { useState } from "react";
import { PlusSquare, Share } from "@/components/icons";
import { useInstall } from "@/lib/install";
import { Phone3D } from "./art/Objects";
import { Button } from "./ui";

const step = "grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full bg-sunken font-mono text-[13px] font-semibold text-ink";

/**
 * Offers to install the app, only to people who have not. Chrome and Android get a one-tap button; iPhone gets the steps Safari needs,
 * because Safari cannot install from a button. "Not now" hides it for this visit; it comes back until the app is installed.
 */
export function InstallPrompt() {
  const { state, install, markInstalled } = useInstall();
  const [hidden, setHidden] = useState(false);
  if (!state.show || hidden) return null;
  const notNow = <button type="button" onClick={() => setHidden(true)} className="inline-flex h-11 items-center text-[15px] font-semibold text-muted hover:text-ink">Not now</button>;
  return (
    <section aria-label="Add LearnIt to your Home Screen" className="rounded-[20px] bg-surface p-4 shadow-[inset_0_0_0_1.5px_var(--line),0_4px_0_var(--line)]">
      <div className="flex items-start gap-3.5">
        <Phone3D size={52} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-bold text-ink">Add LearnIt to your Home Screen</h2>
          <p className="mt-1 text-pretty text-sm leading-relaxed text-ink-2">It opens like an app, and your daily reminder can reach you. Takes 10 seconds.</p>
        </div>
      </div>
      {state.canPrompt && (
        <div className="mt-3.5 flex items-center gap-4">
          <Button variant="secondary" size="sm" onClick={() => void install()}>Add to Home Screen</Button>
          {notNow}
        </div>
      )}
      {(state.manual || state.ios) && (
        <>
          <ol className="mt-3.5 grid gap-2.5 text-[15px] text-ink-2">
            {state.ios ? (
              <>
                <li className="flex items-center gap-2.5"><span className={step}>1</span><span>Tap <b className="text-ink">Share</b> <Share size={15} aria-hidden className="inline align-[-2px]" /> in Safari</span></li>
                <li className="flex items-center gap-2.5"><span className={step}>2</span><span>Choose <b className="text-ink">Add to Home Screen</b> <PlusSquare size={15} aria-hidden className="inline align-[-2px]" /></span></li>
                <li className="flex items-center gap-2.5"><span className={step}>3</span><span>Tap <b className="text-ink">Add</b></span></li>
              </>
            ) : (
              <>
                <li className="flex items-center gap-2.5"><span className={step}>1</span><span>Open your browser menu (the three dots)</span></li>
                <li className="flex items-center gap-2.5"><span className={step}>2</span><span>Choose <b className="text-ink">Install app</b> or <b className="text-ink">Add to Home screen</b></span></li>
              </>
            )}
          </ol>
          {state.manual && <p className="mt-2.5 text-xs text-muted">Inside Instagram, Telegram or another app? Open LearnIt in Chrome first.</p>}
          <div className="mt-3 flex items-center gap-4">
            <Button variant="outline" size="sm" onClick={markInstalled}>I have added it</Button>
            {notNow}
          </div>
        </>
      )}
    </section>
  );
}
