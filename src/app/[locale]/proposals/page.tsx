import { getTranslations, setRequestLocale } from "next-intl/server";
import { clsx } from "clsx";
import { Link, redirect } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { ProposalForm } from "@/components/proposals/ProposalForm";
import { WithdrawButton } from "@/components/proposals/WithdrawButton";
import { STATUS_STYLE } from "@/lib/proposals";

/** Citizens propose anything for the site, and follow what became of it. */
export default async function ProposalsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const supabase = await createClient();
  const { data: auth } = await getAuthUser();
  if (!auth.user) {
    redirect({ href: "/login", locale });
  }
  const me = auth.user!.id;
  const t = await getTranslations("proposals");

  const { data: rows } = await supabase
    .from("proposals")
    .select("*")
    .eq("user_id", me)
    .order("created_at", { ascending: false });
  const proposals = rows ?? [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="-mt-4 mb-3 text-sm text-party-cream/60">{t("intro")}</p>
      <p className="mb-8 text-sm text-party-cream/60">
        {t("badgesElsewhere")}{" "}
        <Link href="/atzar/badges" className="text-party-red underline underline-offset-4">
          {t("badgesLink")}
        </Link>
      </p>

      <PosterCard className="mb-6">
        <p className="font-display mb-3 text-xs uppercase tracking-widest text-party-red">{t("form.heading")}</p>
        <ProposalForm meId={me} />
      </PosterCard>

      <PosterCard>
        <p className="mb-4 text-xs uppercase tracking-widest text-party-cream/50">{t("mine.title")}</p>
        {proposals.length === 0 ? (
          <p className="text-sm text-party-cream/50">{t("mine.empty")}</p>
        ) : (
          <ul className="divide-y divide-party-cream/10">
            {proposals.map((proposal) => (
              <li key={proposal.id} className="flex flex-col gap-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-sm uppercase tracking-wide text-party-cream">{proposal.title}</p>
                  <span
                    className={clsx(
                      "border px-2 py-0.5 text-[11px] uppercase tracking-widest",
                      STATUS_STYLE[proposal.status],
                    )}
                  >
                    {t(`status.${proposal.status}`)}
                  </span>
                </div>
                <p className="text-xs uppercase tracking-widest text-party-cream/40">
                  {t(`categories.${proposal.category}`)}
                </p>
                <p className="whitespace-pre-line text-sm text-party-cream/70">{proposal.description}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-party-cream/40">
                    {new Date(proposal.created_at).toLocaleDateString(locale)}
                  </span>
                  {proposal.status === "pending" && <WithdrawButton id={proposal.id} title={proposal.title} />}
                </div>
                {proposal.reward !== null ? (
                  <p className="text-sm text-atzar-gold-bright">{t("mine.rewarded", { coins: proposal.reward })}</p>
                ) : (
                  (proposal.status === "accepted" || proposal.status === "implemented") && (
                    <p className="text-xs text-atzar-gold/80">{t(`mine.${proposal.status}Hint`)}</p>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </PosterCard>
    </div>
  );
}
