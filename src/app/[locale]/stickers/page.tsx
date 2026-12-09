import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { LinkButton } from "@/components/ui/LinkButton";
import { ReportSpotForm } from "@/components/stickers/ReportSpotForm";
import { StickerMap, type MapSpot } from "@/components/stickers/StickerMap";
import { DeleteSpotButton } from "@/components/stickers/DeleteSpotButton";
import { stickerPhotoUrl } from "@/lib/stickers";

/** Spots drawn on the map. */
const MAP_LIMIT = 2000;
/** Photos in the "recent" gallery. */
const RECENT_LIMIT = 24;

export default async function StickersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { locale } = await params;
  const requestedPage = Number((await searchParams).page);
  setRequestLocale(locale);

  const t = await getTranslations("stickers");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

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
  const pages = Math.max(1, Math.ceil(spots.length / RECENT_LIMIT));
  const page =
    Number.isInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pages) : 1;
  const recent = spots.slice((page - 1) * RECENT_LIMIT, page * RECENT_LIMIT);
  const day = (value: string) => new Date(value).toLocaleDateString(locale);

  const mapSpots: MapSpot[] = spots.map((spot) => ({
    id: spot.id,
    latitude: spot.latitude,
    longitude: spot.longitude,
    stickers: spot.sticker_count,
    photoUrl: stickerPhotoUrl(spot.photo_path),
    title: t("stickerCount", { count: spot.sticker_count }),
    caption: t("byline", { author: spot.author_username, date: day(spot.created_at) }),
  }));

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-8 max-w-2xl text-party-cream/70">{t("intro")}</p>

      <PosterCard className="mb-10">
        <h3 className="font-display mb-4 text-xl uppercase tracking-wide text-party-cream">
          {t("report.title")}
        </h3>
        <ReportSpotForm userId={auth.user.id} />
      </PosterCard>

      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">
          {t("map.title")}
        </h3>
        <p className="text-sm text-party-cream/60">
          {t("totals", { stickers: totalStickers, spots: spots.length })}
        </p>
      </div>
      {error && <p className="mb-4 text-sm text-party-red">{t("loadError")}</p>}
      <div className="mb-12">
        <StickerMap spots={mapSpots} />
      </div>

      <h3 className="font-display mb-4 text-xl uppercase tracking-wide text-party-cream">
        {t("recent.title")}
      </h3>
      {spots.length === 0 ? (
        <PosterCard>
          <p className="text-party-cream/60">{t("recent.empty")}</p>
        </PosterCard>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {recent.map((spot) => (
            <li key={spot.id} className="border border-party-cream/20 bg-party-black-soft">
              <a
                href={stickerPhotoUrl(spot.photo_path)}
                target="_blank"
                rel="noreferrer"
                className="block"
              >
                {/* Already shrunk before upload, so not run through image optimisation. */}
                <Image
                  src={stickerPhotoUrl(spot.photo_path)}
                  alt={t("recent.alt", { author: spot.author_username })}
                  width={400}
                  height={533}
                  unoptimized
                  className="aspect-[3/4] w-full object-cover"
                />
              </a>
              <div className="flex flex-col gap-1 p-3">
                <p className="font-display text-sm text-party-red">
                  {t("stickerCount", { count: spot.sticker_count })}
                </p>
                <p className="truncate text-xs text-party-cream/60">
                  {t("byline", { author: spot.author_username, date: day(spot.created_at) })}
                </p>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${spot.latitude}&mlon=${spot.longitude}#map=18/${spot.latitude}/${spot.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-party-cream/50 underline underline-offset-2 hover:text-party-cream"
                >
                  {t("recent.openMap")}
                </a>
                {isAdmin && (
                  <div className="mt-2">
                    <DeleteSpotButton spotId={spot.id} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-between gap-4 text-xs uppercase tracking-widest">
          {page > 1 ? (
            <LinkButton href={`/stickers?page=${page - 1}`} variant="ghost" className="px-0">
              {t("recent.newer")}
            </LinkButton>
          ) : (
            <span />
          )}
          <span className="text-party-cream/50">{t("recent.page", { page, pages })}</span>
          {page < pages ? (
            <LinkButton href={`/stickers?page=${page + 1}`} variant="ghost" className="px-0">
              {t("recent.older")}
            </LinkButton>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
