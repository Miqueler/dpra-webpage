import { getTranslations, setRequestLocale } from "next-intl/server";
import { clsx } from "clsx";
import { redirect } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { ProposeBadgeForm } from "@/components/atzar/ProposeBadgeForm";
import { WithdrawProposalButton } from "@/components/atzar/WithdrawProposalButton";
import { PROPOSAL_STATUS_STYLE } from "@/lib/atzar/proposals";

/** Citizens propose new ATZAR badges, and follow what became of them. */
export default async function AtzarBadgeProposalsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const supabase = await createClient();
  const { data: auth } = await getAuthUser();
  if (!auth.user) {
    redirect({ href: "/login", locale });
  }
  const me = auth.user!.id;

  const t = await getTranslations("atzar.proposals");

  const { data: rows } = await supabase
    .from("badge_proposals")
    .select("*")
    .eq("user_id", me)
    .order("created_at", { ascending: false });
  const proposals = rows ?? [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-8 -mt-4 text-sm text-party-cream/60">{t("intro")}</p>

      <PosterCard className="mb-6 border-atzar-gold/25 bg-atzar-black/60">
        <p className="font-display mb-3 text-xs uppercase tracking-widest text-atzar-gold">
          {t("form.heading")}
        </p>
        <ProposeBadgeForm meId={me} />
      </PosterCard>

      <PosterCard className="border-atzar-gold/25 bg-atzar-black/60">
        <p className="mb-4 text-xs uppercase tracking-widest text-party-cream/50">
          {t("mine.title")}
        </p>
        {proposals.length === 0 ? (
          <p className="text-sm text-party-cream/50">{t("mine.empty")}</p>
        ) : (
          <ul className="divide-y divide-atzar-gold/10">
            {proposals.map((proposal) => (
              <li key={proposal.id} className="flex flex-col gap-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-sm uppercase tracking-wide text-party-cream">
                    {proposal.title}
                  </p>
                  <span
                    className={clsx(
                      "border px-2 py-0.5 text-[11px] uppercase tracking-widest",
                      PROPOSAL_STATUS_STYLE[proposal.status],
                    )}
                  >
                    {t(`status.${proposal.status}`)}
                  </span>
                </div>
                <p className="whitespace-pre-line text-sm text-party-cream/70">{proposal.description}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-party-cream/40">
                    {new Date(proposal.created_at).toLocaleDateString(locale)}
                  </span>
                  {proposal.status === "pending" && (
                    <WithdrawProposalButton id={proposal.id} title={proposal.title} />
                  )}
                </div>
                {proposal.status === "accepted" && (
                  <p className="text-xs text-atzar-gold/80">{t("mine.acceptedHint")}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </PosterCard>
    </div>
  );
}
