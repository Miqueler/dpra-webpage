import type { WornHat } from "@/lib/cosmetics/hats";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { DailyBonusButton } from "@/components/profile/DailyBonusButton";
import { InviteForm } from "@/components/profile/InviteForm";
import { EventCodeForm } from "@/components/profile/EventCodeForm";
import { StreakCard } from "@/components/profile/StreakCard";
import { Avatar } from "@/components/cosmetics/Avatar";
import { HatWardrobe } from "@/components/cosmetics/HatWardrobe";
import { UsernameForm } from "@/components/profile/UsernameForm";
import { computeStreak } from "@/lib/atzar/streak";
import { gameDay } from "@/lib/games/day";

/** How far back a streak is counted: past the last milestone. */
const STREAK_DAYS = 400;

export default async function ProfilePage({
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", auth.user!.id)
    .single();

  if (!profile) {
    redirect({ href: "/login", locale });
  }

  const activityDay = gameDay();
  const [{ data: activity }, { data: milestones }, { data: hats }, { data: finishes }] = await Promise.all([
    supabase
      .from("activity_days")
      .select("day")
      .eq("user_id", auth.user!.id)
      .order("day", { ascending: false })
      .limit(STREAK_DAYS),
    supabase.from("streak_milestones").select("days, coins").order("days"),
    supabase.from("citizen_hats").select("hat, equipped, finish").eq("user_id", auth.user!.id),
    supabase.from("citizen_hat_finishes").select("hat, finish").eq("user_id", auth.user!.id),
  ]);
  const wornRow = (hats ?? []).find((h) => h.equipped);
  const wornHat: WornHat | null = wornRow ? { hat: wornRow.hat, finish: wornRow.finish } : null;
  const activeDays = (activity ?? []).map((a) => a.day);

  const t = await getTranslations("auth.profile");
  const tRanks = await getTranslations("common.ranks");
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("rank")} title={t("title")} />

      <PosterCard className="mb-6 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <Avatar
          src={profile!.avatar_url}
          username={profile!.username}
          hat={wornHat}
          size={64}
          className="mt-8 sm:mt-6"
        />
        <div className="flex-1">
          <p className="font-display text-2xl">{profile!.username}</p>
          <p className="text-sm uppercase tracking-widest text-party-red">
            {tRanks(profile!.rank)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-3xl text-atzar-gold">{profile!.coins}¤</p>
          <p className="text-xs uppercase tracking-widest text-party-cream/50">
            {t("coins")}
          </p>
        </div>
      </PosterCard>

      <PosterCard className="mb-6">
        <UsernameForm userId={profile!.id} currentUsername={profile!.username} />
      </PosterCard>

      <PosterCard className="mb-6">
        <HatWardrobe owned={(hats ?? []).map((h) => h.hat)} finishes={finishes ?? []} worn={wornHat} />
      </PosterCard>

      <PosterCard className="mb-6">
        <DailyBonusButton alreadyClaimed={profile!.last_daily_bonus_at === today} />
      </PosterCard>

      <PosterCard className="mb-6">
        <StreakCard
          streak={computeStreak(activeDays, activityDay)}
          activeToday={activeDays.includes(activityDay)}
          milestones={milestones ?? []}
        />
      </PosterCard>

      <PosterCard className="mb-6">
        <p className="mb-3 text-xs uppercase tracking-widest text-party-cream/50">
          {t("inviteHint")}
        </p>
        <InviteForm alreadyInvited={profile!.invited_by !== null} />
      </PosterCard>

      <PosterCard className="mb-6">
        <p className="mb-3 text-xs uppercase tracking-widest text-party-cream/50">{t("eventCode")}</p>
        <EventCodeForm />
      </PosterCard>

      <PosterCard className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-sm uppercase tracking-widest text-party-red">{t("proposals.title")}</p>
          <p className="text-sm text-party-cream/60">{t("proposals.body")}</p>
        </div>
        <Link
          href="/proposals"
          className="font-display whitespace-nowrap border border-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-red"
        >
          {t("proposals.cta")}
        </Link>
      </PosterCard>

      <LogoutButton />
    </div>
  );
}
