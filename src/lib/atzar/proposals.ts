import type { BadgeProposalStatus } from "@/types/database";

/** How each status of a badge proposal is drawn. */
export const PROPOSAL_STATUS_STYLE: Record<BadgeProposalStatus, string> = {
  pending: "border-party-cream/30 text-party-cream/60",
  accepted: "border-atzar-gold text-atzar-gold-bright",
  rejected: "border-party-red/60 text-party-red",
};
