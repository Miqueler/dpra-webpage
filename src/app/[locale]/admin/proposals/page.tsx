import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin";
import { PROPOSAL_STATUS_STYLE } from "@/lib/atzar/proposals";
import { Panel } from "@/components/admin/AdminParts";
import { BadgeProposalReview } from "@/components/admin/BadgeProposalReview";
import { ProposalReview } from "@/components/admin/ProposalReview";
import { STATUS_STYLE, pendingFirst } from "@/lib/proposals";

export default async function AdminProposalsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase, profile: me } = await requireAdmin(locale);

  const [{ data: proposalRows }, { data: generalRows }, { data: people }] = await Promise.all([
    supabase.from("badge_proposals").select("*").order("created_at", { ascending: false }),
    supabase.from("proposals").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, username"),
  ]);
  const t = await getTranslations("admin");
  const usernames = new Map((people ?? []).map((p) => [p.id, p.username]));
  const day = (value: string) => new Date(value).toLocaleDateString(locale);
  // Waiting ones first, then the rest, newest first within each.
  const proposals = [...(proposalRows ?? [])].sort(
    (a, b) => Number(b.status === "pending") - Number(a.status === "pending"),
  );

  const general = pendingFirst(generalRows ?? []);

  return (
    <>
    <Panel title={t("proposals.title")} hint={t("proposals.hint")}>
      {general.length === 0 ? (
        <p className="py-6 text-sm text-party-cream/50">{t("proposals.empty")}</p>
      ) : (
        <ul className="divide-y divide-party-cream/10">
          {general.map((proposal) => (
            <li key={proposal.id} className="flex flex-col gap-2 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm uppercase tracking-wide text-party-cream">{proposal.title}</p>
                <span
                  className={clsx("border px-2 py-0.5 text-[11px] uppercase tracking-widest", STATUS_STYLE[proposal.status])}
                >
                  {t(`proposals.status.${proposal.status}`)}
                </span>
              </div>
              <p className="text-xs uppercase tracking-widest text-party-cream/40">
                {t(`proposals.categories.${proposal.category}`)}
              </p>
              <p className="whitespace-pre-line text-sm text-party-cream/70">{proposal.description}</p>
              <p className="text-xs text-party-cream/40">
                {t("badgeProposals.byline", {
                  author: usernames.get(proposal.user_id) ?? "—",
                  date: day(proposal.created_at),
                })}
                {proposal.reviewed_at &&
                  ` · ${t("badgeProposals.reviewed", {
                    by: (proposal.reviewed_by && usernames.get(proposal.reviewed_by)) ?? "—",
                    date: day(proposal.reviewed_at),
                  })}`}
              </p>
              {proposal.reward !== null && proposal.rewarded_at && (
                <p className="text-sm text-atzar-gold-bright">
                  {t("proposals.rewarded", {
                    coins: proposal.reward,
                    by: (proposal.rewarded_by && usernames.get(proposal.rewarded_by)) ?? "—",
                    date: day(proposal.rewarded_at),
                  })}
                </p>
              )}
              <ProposalReview
                id={proposal.id}
                title={proposal.title}
                status={proposal.status}
                rewarded={proposal.reward !== null}
                own={proposal.user_id === me.id}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>

    <Panel title={t("badgeProposals.title")} hint={t("badgeProposals.hint")}>
      {proposals.length === 0 ? (
        <p className="py-6 text-sm text-party-cream/50">{t("badgeProposals.empty")}</p>
      ) : (
        <ul className="divide-y divide-party-cream/10">
          {proposals.map((proposal) => (
            <li key={proposal.id} className="flex flex-col gap-2 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm uppercase tracking-wide text-party-cream">{proposal.title}</p>
                <span
                  className={clsx(
                    "border px-2 py-0.5 text-[11px] uppercase tracking-widest",
                    PROPOSAL_STATUS_STYLE[proposal.status],
                  )}
                >
                  {t(`badgeProposals.status.${proposal.status}`)}
                </span>
              </div>
              <p className="whitespace-pre-line text-sm text-party-cream/70">{proposal.description}</p>
              <p className="text-xs text-party-cream/40">
                {t("badgeProposals.byline", {
                  author: usernames.get(proposal.user_id) ?? "—",
                  date: day(proposal.created_at),
                })}
                {proposal.reviewed_at &&
                  ` · ${t("badgeProposals.reviewed", {
                    by: (proposal.reviewed_by && usernames.get(proposal.reviewed_by)) ?? "—",
                    date: day(proposal.reviewed_at),
                  })}`}
              </p>
              <BadgeProposalReview id={proposal.id} title={proposal.title} status={proposal.status} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
    </>
  );
}
