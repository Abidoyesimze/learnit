import type { Metadata } from "next";
import type { ReactNode } from "react";

/** The Dataroom is private to the partner's team, so it gets its own title and stays out of search results. */
export const metadata: Metadata = {
  title: "LearnIt Dataroom",
  description: "Signups, people and field notes for the LearnIt and Blocstreet partnership.",
  robots: { index: false, follow: false },
};

export default function BlocstreetLayout({ children }: { children: ReactNode }) {
  return children;
}
