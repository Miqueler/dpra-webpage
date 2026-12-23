import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { STICKER_GROUPS, STICKERS } from "@/lib/cosmetics/catalog";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { StickerArt } from "@/components/cosmetics/StickerArt";

export default async function StickerAlbumPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("games.stickers");
  const supabase = await createClient();
  const { data: auth } = await getAuthUser();

  let owned = new Set<string>();
  if (auth.user) {
    const { data } = await supabase.from("citizen_stickers").select("sticker").eq("user_id", auth.user.id);
    owned = new Set((data ?? []).map((row) => row.sticker));
  }

  const link =
    "text-xs uppercase tracking-widest text-party-cream/60 underline underline-offset-4 hover:text-party-cream";

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <Link
        href="/games"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {t("album.back")}
      </Link>
      <SectionHeading eyebrow={t("album.eyebrow")} title={t("album.title")} />
      <p className="mb-4 max-w-2xl text-party-cream/70">{t("album.intro")}</p>
      <div className="mb-10 flex flex-wrap items-center gap-6">
        {auth.user ? (
          <p className="font-display text-lg uppercase tracking-widest text-atzar-gold">
            {t("album.count", { owned: owned.size, total: STICKERS.length })}
          </p>
        ) : (
          <p className="text-sm text-party-cream/70">
            {t("album.loggedOut")}{" "}
            <Link href="/login" className="text-party-red underline underline-offset-4">
              {t("album.login")}
            </Link>
          </p>
        )}
        <Link href="/games/shop" className={link}>
          {t("album.toShop")}
        </Link>
      </div>

      <div className="flex flex-col gap-8">
        {STICKER_GROUPS.map((group) => (
          <PosterCard key={group}>
            <h3 className="font-display mb-6 text-xl uppercase tracking-wide text-party-cream">
              {t(`groups.${group}`)}
            </h3>
            <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
              {STICKERS.filter((s) => s.group === group).map((sticker) => {
                const has = owned.has(sticker.id);
                const name = t(`items.${sticker.id}.name`);
                return (
                  <li key={sticker.id} className="flex flex-col items-center gap-2 text-center">
                    <StickerArt art={sticker.art} locked={!has} className="h-24 w-24" />
                    <span className="font-display text-sm uppercase tracking-wide text-party-cream">
                      {name}
                    </span>
                    {/* How an earned sticker is earned is told only once it is. */}
                    {sticker.price !== undefined
                      ? !has && (
                          <span className="text-xs text-party-cream/50">
                            {t("album.inShop", { price: sticker.price })}
                          </span>
                        )
                      : has && (
                          <span className="text-xs text-party-cream/50">{t(`items.${sticker.id}.hint`)}</span>
                        )}
                  </li>
                );
              })}
            </ul>
          </PosterCard>
        ))}
      </div>
    </div>
  );
}
