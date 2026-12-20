/** Shared journey icons and short descriptions for the goal tiles. */
export const GOAL_ORDER = ["buy", "sell", "rent", "finance", "listing"] as const;
export type Goal = (typeof GOAL_ORDER)[number];

export const GOAL_TEXT: Record<Goal, { label: string; desc: string; accent: boolean }> = {
  buy: { label: "Buy", desc: "Find and purchase a home", accent: false },
  sell: { label: "Sell", desc: "Get your home value and a plan", accent: true },
  rent: { label: "Rent", desc: "Find a place to rent", accent: false },
  finance: { label: "Finance", desc: "Pre-approval, refinance, loans", accent: true },
  listing: { label: "List a rental", desc: "Rent out a property you own", accent: false },
};

export const isGoal = (k: string): k is Goal => (GOAL_ORDER as readonly string[]).includes(k);

/** Parse "buy,sell" into a clean, ordered, de-duplicated list. */
export const parseGoals = (s?: string | null): Goal[] => {
  const set = new Set((s ?? "").split(",").map((x) => x.trim()).filter(isGoal));
  return GOAL_ORDER.filter((g) => set.has(g));
};

const P: Record<Goal, React.ReactNode> = {
  buy: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  sell: <><path d="M5 21V4h10l4 4v13" /><path d="M5 21h14" /><path d="M9 12h6M9 16h6" /></>,
  rent: <><circle cx="8" cy="12" r="4" /><path d="M12 12h9M18 12v4M15 12v3" /></>,
  finance: <><circle cx="12" cy="12" r="9" /><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2" /></>,
  listing: <><path d="M4 21V8l8-5 8 5v13" /><path d="M9 21v-5h6v5M9 11h.01M15 11h.01" /></>,
};

export function GoalIcon({ k }: { k: Goal }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{P[k]}</svg>;
}
