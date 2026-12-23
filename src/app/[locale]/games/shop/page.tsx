import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { SHOP_STICKERS } from "@/lib/cosmetics/catalog";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { BuyStickerButton } from "@/components/cosmetics/BuyStickerButton";
import { StickerArt } from "@/components/cosmetics/StickerArt";
import { featureOpen } from "@/lib/features";

export default async function StickerShopPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("games.stickers");
  const supabase = await createClient();
  const [{ data: auth }, open] = await Promise.all([getAuthUser(), featureOpen(supabase, "shop")]);

  let coins: number | null = null;
  let owned = new Set<string>();
  if (auth.user) {
    const [{ data: profile }, { data: stickers }] = await Promise.all([
      supabase.from("profiles").select("coins").eq("id", auth.user.id).single(),
      supabase.from("citizen_stickers").select("sticker").eq("user_id", auth.user.id),
    ]);
    coins = profile?.coins ?? 0;
    owned = new Set((stickers ?? []).map((row) => row.sticker));
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <Link
        href="/games"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {t("album.back")}
      </Link>
      <SectionHeading eyebrow={t("shop.eyebrow")} title={t("shop.title")} />
      <p className="mb-4 max-w-2xl text-party-cream/70">{t("shop.intro")}</p>
      {!open && (
        <p className="mb-6 max-w-2xl border border-party-red/60 px-4 py-3 text-sm text-party-red">{t("shop.closed")}</p>
      )}
      <div className="mb-10 flex flex-wrap items-center gap-6">
        {coins !== null ? (
          <p className="font-display text-lg uppercase tracking-widest text-atzar-gold">
            {t("shop.balance", { coins })}
          </p>
        ) : (
          <p className="text-sm text-party-cream/70">
            {t("shop.loggedOut")}{" "}
            <Link href="/login" className="text-party-red underline underline-offset-4">
              {t("album.login")}
            </Link>
          </p>
        )}
        <Link
          href="/games/achievements"
          className="text-xs uppercase tracking-widest text-party-cream/60 underline underline-offset-4 hover:text-party-cream"
        >
          {t("album.toAlbum")}
        </Link>
      </div>

      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {SHOP_STICKERS.map((sticker) => {
          const name = t(`items.${sticker.id}.name`);
          const price = sticker.price!;
          return (
            <li key={sticker.id}>
              <PosterCard className="flex h-full flex-col items-center gap-3 p-4 text-center sm:p-5">
                <StickerArt art={sticker.art} className="h-28 w-28" />
                <span className="font-display flex-1 text-sm uppercase tracking-wide text-party-cream">
                  {name}
                </span>
                {coins === null ? (
                  <span className="font-display text-atzar-gold">{price}¤</span>
                ) : (
                  <BuyStickerButton
                    sticker={sticker.id}
                    name={name}
                    price={price}
                    owned={owned.has(sticker.id)}
                    affordable={coins >= price}
                  />
                )}
              </PosterCard>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
