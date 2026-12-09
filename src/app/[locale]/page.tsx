import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { LinkButton } from "@/components/ui/LinkButton";
import { WatchingEye } from "@/components/ui/WatchingEye";
import { Link } from "@/i18n/navigation";
import { excerpt } from "@/lib/bulletin";
import { stickerPhotoUrl } from "@/lib/stickers";
import type { Bulletin, Profile, StickerSpot } from "@/types/database";

/** Sticker photos shown on a citizen's home page. */
const RECENT_PHOTOS = 3;
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (auth.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", auth.user.id)
      .maybeSingle();
    if (profile) return CitizenHome({ locale, profile });
  }

  return VisitorHome();
}

function ClosingBanner({ slogan }: { slogan: string }) {
  return (
    <section className="border-t border-party-cream/15 bg-party-red">
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 px-4 py-16 text-center sm:px-8 sm:py-20">
        <WatchingEye className="h-14 w-24 text-party-black! sm:h-20 sm:w-36" />
        <p className="font-display text-2xl uppercase tracking-[0.2em] text-party-cream sm:text-4xl">
          {slogan}
        </p>
      </div>
    </section>
  );
}

function Teaser({
  title,
  body,
  cta,
  href,
}: {
  title: string;
  body: string;
  cta: string;
  href: string;
}) {
  return (
    <PosterCard className="flex flex-col gap-4">
      <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">{title}</h3>
      <p className="flex-1 text-sm text-party-cream/75">{body}</p>
      <LinkButton href={href} variant="ghost" className="self-start px-0">
        {cta}
      </LinkButton>
    </PosterCard>
  );
}

/** The home page for visitors who have not logged in. */
async function VisitorHome() {
  const t = await getTranslations("home");

  return (
    <>
      {/* Hero */}
      <section className="propaganda-grain relative overflow-hidden border-b border-party-cream/15 bg-party-black">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-6 px-4 py-20 text-center sm:px-8 sm:py-28">
          <WatchingEye className="h-16 w-28 sm:h-20 sm:w-36" />
          <p className="font-display text-xs uppercase tracking-[0.3em] text-party-red">
            {t("hero.eyebrow")}
          </p>
          <h1 className="font-display text-4xl uppercase leading-tight tracking-wide text-party-cream sm:text-6xl">
            {t("hero.title")}
          </h1>
          <p className="font-display text-sm uppercase tracking-widest text-party-cream/70 sm:text-base">
            {t("hero.subtitle")}
          </p>
          <p className="max-w-2xl text-base text-party-cream/80 sm:text-lg">
            {t("hero.tagline")}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
            <LinkButton href="/recruitment" variant="primary">
              {t("hero.ctaPrimary")}
            </LinkButton>
            <LinkButton href="/projects#program" variant="secondary">
              {t("hero.ctaSecondary")}
            </LinkButton>
          </div>
        </div>
      </section>

      {/* Lore */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-8 sm:py-24">
        <SectionHeading eyebrow={t("lore.eyebrow")} title={t("hero.title")} />
        <div className="space-y-5 text-party-cream/85">
          <p>{t("lore.paragraph1")}</p>
          <p>{t("lore.paragraph2")}</p>
          <p>{t("lore.paragraph3")}</p>
        </div>
      </section>

      {/* Teasers */}
      <section className="border-t border-party-cream/15 bg-party-black-soft">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-24">
          <SectionHeading eyebrow={t("teasers.eyebrow")} title={t("teasers.title")} />
          <div className="grid gap-6 sm:grid-cols-3">
            <Teaser
              title={t("teasers.party.title")}
              body={t("teasers.party.body")}
              cta={t("teasers.party.cta")}
              href="/projects"
            />
            <Teaser
              title={t("teasers.bulletin.title")}
              body={t("teasers.bulletin.body")}
              cta={t("teasers.bulletin.cta")}
              href="/bulletin"
            />
            <Teaser
              title={t("teasers.atzar.title")}
              body={t("teasers.atzar.body")}
              cta={t("teasers.atzar.cta")}
              href="/atzar"
            />
          </div>
        </div>
      </section>

      <ClosingBanner slogan={t("closing.slogan")} />
    </>
  );
}

/** The home page for a logged-in citizen: the news, and a way into everything. */
async function CitizenHome({ locale, profile }: { locale: string; profile: Profile }) {
  const t = await getTranslations("home");
  const tc = await getTranslations("home.citizen");
  const tRanks = await getTranslations("common.ranks");
  const supabase = await createClient();

  const [{ data: bulletinRows }, { data: spotRows }] = await Promise.all([
    supabase.from("bulletins").select("*").order("created_at", { ascending: false }).limit(1),
    supabase
      .from("sticker_spots")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(RECENT_PHOTOS),
  ]);
  const bulletin: Bulletin | null = bulletinRows?.[0] ?? null;
  const spots: StickerSpot[] = spotRows ?? [];

  const week = (value: string) =>
    new Date(`${value}T00:00:00Z`).toLocaleDateString(locale, {
      timeZone: "UTC",
      day: "numeric",
      month: "long",
    });
  const day = (value: string) => new Date(value).toLocaleDateString(locale);

  const sections = [
    { key: "party", href: "/projects" },
    { key: "bulletin", href: "/bulletin" },
    { key: "stickers", href: "/stickers" },
    { key: "atzar", href: "/atzar" },
    { key: "profile", href: "/profile" },
    ...(profile.is_admin ? [{ key: "admin", href: "/admin" }] : []),
  ] as const;

  return (
    <>
      {/* Greeting */}
      <section className="propaganda-grain relative border-b border-party-cream/15 bg-party-black">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-16">
          <div className="flex items-center gap-5">
            <WatchingEye className="hidden h-14 w-24 shrink-0 sm:block" />
            <div>
              <p className="font-display text-xs uppercase tracking-[0.3em] text-party-red">
                {tc("eyebrow")}
              </p>
              <h1 className="font-display mt-1 text-3xl uppercase tracking-wide text-party-cream sm:text-4xl">
                {tc("welcome", { username: profile.username })}
              </h1>
              <p className="mt-1 text-sm text-party-cream/60">{tc("subtitle")}</p>
            </div>
          </div>
          <Link
            href="/profile"
            className="flex items-center gap-4 self-start border border-party-cream/20 px-4 py-3 hover:border-party-cream/50 sm:self-auto"
          >
            <span className="text-xs uppercase tracking-widest text-party-red">
              {tRanks(profile.rank)}
            </span>
            <span className="font-display text-2xl text-atzar-gold">{profile.coins}¤</span>
          </Link>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-8 lg:grid-cols-5">
        {/* Weekly bulletin */}
        <section className="lg:col-span-3">
          <SectionHeading eyebrow={tc("bulletin.eyebrow")} title={tc("bulletin.title")} className="mb-6" />
          <PosterCard className="flex flex-col gap-4">
            {bulletin ? (
              <>
                <p className="font-display text-xs uppercase tracking-[0.3em] text-party-red">
                  {tc("bulletin.weekOf", { date: week(bulletin.week_of) })}
                </p>
                <h3 className="font-display text-2xl uppercase tracking-wide text-party-cream">
                  {bulletin.title}
                </h3>
                <p className="text-xs uppercase tracking-widest text-party-cream/50">
                  {tc("bulletin.by", { author: bulletin.author_username })}
                </p>
                <p className="text-party-cream/85">{excerpt(bulletin.body)}</p>
              </>
            ) : (
              <p className="text-party-cream/60">{tc("bulletin.empty")}</p>
            )}
            <LinkButton href="/bulletin" variant="ghost" className="self-start px-0">
              {bulletin ? tc("bulletin.cta") : tc("bulletin.archive")}
            </LinkButton>
          </PosterCard>
        </section>

        {/* Latest sticker photos */}
        <section className="lg:col-span-2">
          <SectionHeading eyebrow={tc("stickers.eyebrow")} title={tc("stickers.title")} className="mb-6" />
          {spots.length === 0 ? (
            <PosterCard>
              <p className="text-party-cream/60">{tc("stickers.empty")}</p>
            </PosterCard>
          ) : (
            <ul className="grid grid-cols-3 gap-3">
              {spots.map((spot) => (
                <li key={spot.id} className="border border-party-cream/20 bg-party-black-soft">
                  <Link href="/stickers" className="block">
                    <Image
                      src={stickerPhotoUrl(spot.photo_path)}
                      alt={tc("stickers.alt", { author: spot.author_username })}
                      width={240}
                      height={320}
                      unoptimized
                      className="aspect-[3/4] w-full object-cover"
                    />
                  </Link>
                  <div className="p-2">
                    <p className="font-display text-xs text-party-red">
                      {tc("stickers.count", { count: spot.sticker_count })}
                    </p>
                    <p className="truncate text-[11px] text-party-cream/50">
                      {spot.author_username} · {day(spot.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
            <LinkButton href="/stickers" variant="ghost" className="px-0">
              {tc("stickers.cta")}
            </LinkButton>
          </div>
        </section>
      </div>

      {/* Everything else */}
      <section className="border-t border-party-cream/15 bg-party-black-soft">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16">
          <SectionHeading eyebrow={tc("sections.eyebrow")} title={tc("sections.title")} />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sections.map(({ key, href }) => (
              <li key={key}>
                <Link
                  href={href}
                  className="propaganda-grain group relative flex h-full flex-col gap-2 border border-party-cream/20 bg-party-black p-5 transition-colors hover:border-party-red"
                >
                  <span className="font-display text-lg uppercase tracking-wide text-party-cream group-hover:text-party-red">
                    {tc(`sections.${key}.title`)}
                  </span>
                  <span className="text-sm text-party-cream/65">{tc(`sections.${key}.body`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ClosingBanner slogan={t("closing.slogan")} />
    </>
  );
}
