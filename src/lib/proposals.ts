import type { ProposalCategory, ProposalStatus } from "@/types/database";

/** What a proposal can be about (migration 0037). */
export const PROPOSAL_CATEGORIES = [
  "game",
  "feature",
  "cosmetic",
  "market",
  "atzar",
  "other",
] as const satisfies readonly ProposalCategory[];

/** The longest title and description, and the biggest reward (migration 0037). */
export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 2000;
export const REWARD_MAX = 10_000;
/** The most proposals a citizen may have waiting at once. */
export const PENDING_MAX = 5;

/** How each status is drawn. */
export const STATUS_STYLE: Record<ProposalStatus, string> = {
  pending: "border-party-cream/30 text-party-cream/60",
  accepted: "border-atzar-gold text-atzar-gold-bright",
  rejected: "border-party-red/60 text-party-red",
  implemented: "border-atzar-gold-bright bg-atzar-gold text-party-black",
};

/** Waiting ones first, then the rest, keeping the order they came in. */
export function pendingFirst<T extends { status: ProposalStatus }>(rows: T[]) {
  return [...rows].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
}
