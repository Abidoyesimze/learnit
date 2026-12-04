"use client";
import { useQuery } from "@tanstack/react-query";
import type { Prices } from "@learnit/backend/prices";

/** Dollar prices for G$ and CELO. Public, so it loads without waiting for sign-in. A failure just means no dollar figure is shown. */
export function usePrices() {
  return useQuery({
    queryKey: ["prices"],
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<Prices> => {
      const r = await fetch("/api/prices");
      if (!r.ok) throw new Error("prices");
      return r.json();
    },
  });
}
