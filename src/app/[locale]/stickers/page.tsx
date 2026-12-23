import Image from "next/image";
import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { LinkButton } from "@/components/ui/LinkButton";
import { AddConquest } from "@/components/stickers/AddConquest";
import { LikeButton } from "@/components/stickers/LikeButton";
import { StickerMap, type MapRegion, type MapSpot } from "@/components/stickers/StickerMap";
import { TerritoryLegend } from "@/components/stickers/TerritoryLegend";
import { LIBERATION_STICKERS, regionsFrom } from "@/lib/territory";
import { DeleteSpotButton } from "@/components/stickers/DeleteSpotButton";
import { Avatar } from "@/components/cosmetics/Avatar";
import { wornHats } from "@/lib/cosmetics/worn";
import { stickerPhotoUrl } from "@/lib/stickers";

/** Spots drawn on the map. */
const MAP_LIMIT = 2000;
/** Posts on each page of the feed. */
const FEED_LIMIT = 12;

type Sort = "recent" | "top";

export default async function StickersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; sort?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const sort: Sort = query.sort === "top" ? "top" : "recent";
  const requestedPage = Number(query.page);
  setRequestLocale(locale);

  const t = await getTranslations("stickers");
  const supabase = await createClient();
  const { data: auth } = await getAuthUser();

  if (!auth.user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
        <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
        <PosterCard className="flex flex-col items-start gap-6">
          <p className="text-party-cream/80">{t("loginPrompt")}</p>
          <LinkButton href="/login" variant="primary">
            {t("login")}
          </LinkButton>
        </PosterCard>
      </div>
    );
  }

  const [{ data: rows, error }, { data: profile }] = await Promise.all([
    supabase
      .from("sticker_spots")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(MAP_LIMIT),
    supabase.from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle(),
  ]);

  const spots = rows ?? [];
  const isAdmin = Boolean(profile?.is_admin);
  const totalStickers = spots.reduce((sum, spot) => sum + spot.sticker_count, 0);
  const day = (value: string) => new Date(value).toLocaleDateString(locale);

  // The feed: newest first, or most liked first (newest first among equals).
  const sorted =
    sort === "top"
      ? [...spots].sort((a, b) => b.like_count - a.like_count || (a.created_at < b.created_at ? 1 : -1))
      : spots;
  const pages = Math.max(1, Math.ceil(sorted.length / FEED_LIMIT));
  const page =
    Number.isInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pages) : 1;
  const feed = sorted.slice((page - 1) * FEED_LIMIT, page * FEED_LIMIT);

  // Who liked what, and the authors' pictures and hats, for this page only.
  const authorIds = [...new Set(feed.map((s) => s.user_id).filter((id): id is string => id !== null))];
  const [{ data: myLikes }, { data: authors }, hats] = await Promise.all([
    supabase
      .from("sticker_likes")
      .select("spot_id")
      .eq("user_id", auth.user.id)
      .in(
        "spot_id",
        feed.map((s) => s.id),
      ),
    authorIds.length > 0
      ? supabase.from("profiles").select("id, avatar_url").in("id", authorIds)
      : Promise.resolve({ data: [] as { id: string; avatar_url: string | null }[] }),
    wornHats(supabase, authorIds),
  ]);
  const liked = new Set((myLikes ?? []).map((l) => l.spot_id));
  const avatars = new Map((authors ?? []).map((a) => [a.id, a.avatar_url]));

  const mapSpots: MapSpot[] = spots.map((spot) => ({
    id: spot.id,
    latitude: spot.latitude,
    longitude: spot.longitude,
    stickers: spot.sticker_count,
    photoUrl: stickerPhotoUrl(spot.photo_path),
    title: t("stickerCount", { count: spot.sticker_count }),
    caption: t("byline", { author: spot.author_username, date: day(spot.created_at) }),
  }));

  // The territory: every region with a sticker in it, and how liberated it is.
  const regions = regionsFrom(spots);
  const liberatedRegions = regions.filter((region) => region.liberated).length;
  const mapRegions: MapRegion[] = regions.map((region) => ({
    id: region.id,
    corners: region.corners,
    level: region.level,
    liberated: region.liberated,
    label: region.liberated
      ? t("territory.regionLiberated", { stickers: region.stickers })
      : t("territory.region", {
          stickers: region.stickers,
          needed: LIBERATION_STICKERS,
          percent: Math.round(region.progress * 100),
        }),
  }));

  const pageHref = (p: number) => `/stickers?${new URLSearchParams({ sort, page: String(p) })}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-6 max-w-2xl text-party-cream/70">{t("intro")}</p>

      <div className="mb-10">
        <AddConquest userId={auth.user.id} />
      </div>

      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">
            {t("feed.title")}
          </h3>
          <nav className="flex border border-party-cream/20" aria-label={t("feed.sortLabel")}>
            {(["recent", "top"] as const).map((s) => (
              <Link
                key={s}
                href={`/stickers?sort=${s}`}
                aria-current={sort === s ? "page" : undefined}
                className={clsx(
                  "font-display px-4 py-2 text-xs uppercase tracking-widest",
                  sort === s ? "bg-party-cream text-party-black" : "text-party-cream/70 hover:text-party-cream",
                )}
              >
                {t(`feed.${s}`)}
              </Link>
            ))}
          </nav>
        </div>

        {error && <p className="mb-4 text-sm text-party-red">{t("loadError")}</p>}

        {feed.length === 0 ? (
          <PosterCard>
            <p className="text-party-cream/60">{t("recent.empty")}</p>
          </PosterCard>
        ) : (
          <ol className="flex flex-col gap-8">
            {feed.map((spot) => (
              <li key={spot.id}>
                <article className="border border-party-cream/20 bg-party-black-soft">
                  <header className="flex items-end gap-3 px-4 pb-3 pt-8">
                    <Avatar
                      src={spot.user_id ? avatars.get(spot.user_id) : null}
                      username={spot.author_username}
                      hat={spot.user_id ? hats.get(spot.user_id) : null}
                      size={36}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-party-cream">{spot.author_username}</p>
                      <p className="text-xs text-party-cream/50">
                        <time dateTime={spot.created_at}>{day(spot.created_at)}</time>
                      </p>
                    </div>
                    <p className="font-display text-sm text-party-red">
                      {t("stickerCount", { count: spot.sticker_count })}
                    </p>
                  </header>
                  <a href={stickerPhotoUrl(spot.photo_path)} target="_blank" rel="noreferrer" className="block">
                    {/* Already shrunk before upload, so not run through image optimisation. */}
                    <Image
                      src={stickerPhotoUrl(spot.photo_path)}
                      alt={t("recent.alt", { author: spot.author_username })}
                      width={600}
                      height={800}
                      unoptimized
                      className="aspect-[3/4] w-full object-cover"
                    />
                  </a>
                  <footer className="flex flex-wrap items-center gap-4 px-4 py-3">
                    <LikeButton spotId={spot.id} liked={liked.has(spot.id)} likes={spot.like_count} />
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${spot.latitude}&mlon=${spot.longitude}#map=18/${spot.latitude}/${spot.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-party-cream/50 underline underline-offset-2 hover:text-party-cream"
                    >
                      {t("recent.openMap")}
                    </a>
                    {isAdmin && (
                      <div className="ml-auto">
                        <DeleteSpotButton spotId={spot.id} />
                      </div>
                    )}
                  </footer>
                </article>
              </li>
            ))}
          </ol>
        )}

        {pages > 1 && (
          <nav className="mt-8 flex items-center justify-between gap-4 text-xs uppercase tracking-widest">
            {page > 1 ? (
              <LinkButton href={pageHref(page - 1)} variant="ghost" className="px-0">
                {t("feed.previous")}
              </LinkButton>
            ) : (
              <span />
            )}
            <span className="text-party-cream/50">{t("recent.page", { page, pages })}</span>
            {page < pages ? (
              <LinkButton href={pageHref(page + 1)} variant="ghost" className="px-0">
                {t("feed.next")}
              </LinkButton>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>

      <div className="mb-4 mt-16 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">{t("map.title")}</h3>
        <p className="text-sm text-party-cream/60">
          {t("totals", { stickers: totalStickers, spots: spots.length })}
        </p>
      </div>
      <p className="mb-4 max-w-3xl text-sm text-party-cream/70">
        {t("territory.intro", { needed: LIBERATION_STICKERS })}
      </p>
      <dl className="mb-4 grid grid-cols-2 gap-4 sm:max-w-md">
        <div className="border border-party-red/60 bg-party-black-soft p-4">
          <dt className="text-xs uppercase tracking-widest text-party-cream/50">{t("territory.liberated")}</dt>
          <dd className="font-display mt-1 text-3xl text-party-red">{liberatedRegions}</dd>
        </div>
        <div className="border border-party-cream/20 bg-party-black-soft p-4">
          <dt className="text-xs uppercase tracking-widest text-party-cream/50">{t("territory.underway")}</dt>
          <dd className="font-display mt-1 text-3xl text-party-cream">{regions.length - liberatedRegions}</dd>
        </div>
      </dl>
      <div className="mb-3">
        <TerritoryLegend
          title={t("territory.legend")}
          label={(level, [from, to]) =>
            to === Infinity
              ? t("territory.levelLiberated", { from })
              : from === to
                ? t("stickerCount", { count: from })
                : t("territory.level", { from, to })
          }
        />
      </div>
      <StickerMap spots={mapSpots} regions={mapRegions} />
    </div>
  );
}
