import Image from "next/image";
import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { HATS, LOOTBOX_PRICE, RARITIES, RARITY_ORDER, hatImage } from "@/lib/cosmetics/hats";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { LootboxOpener } from "@/components/cosmetics/LootboxOpener";

export default async function LootboxPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("games.lootbox");
  const tHats = await getTranslations("games.hats");
  const tBack = await getTranslations("games.stickers.album");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  let coins: number | null = null;
  let copies = new Map<string, number>();
  if (auth.user) {
    const [{ data: profile }, { data: hats }] = await Promise.all([
      supabase.from("profiles").select("coins").eq("id", auth.user.id).single(),
      supabase.from("citizen_hats").select("hat, copies").eq("user_id", auth.user.id),
    ]);
    coins = profile?.coins ?? 0;
    copies = new Map((hats ?? []).map((h) => [h.hat, h.copies]));
  }

  const totalWeight = RARITY_ORDER.reduce((sum, r) => sum + RARITIES[r].weight, 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <Link
        href="/games"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {tBack("back")}
      </Link>
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-8 max-w-2xl text-party-cream/70">{t("intro")}</p>

      <div className="mb-8 grid gap-6 md:grid-cols-5">
        <PosterCard className="flex flex-col items-center justify-center gap-4 border-atzar-gold/40 md:col-span-3">
          {coins === null ? (
            <p className="text-sm text-party-cream/70">
              {t("loggedOut")}{" "}
              <Link href="/login" className="text-party-red underline underline-offset-4">
                {t("login")}
              </Link>
            </p>
          ) : (
            <>
              <p className="font-display text-lg uppercase tracking-widest text-atzar-gold">
                {t("balance", { coins })}
              </p>
              <LootboxOpener affordable={coins >= LOOTBOX_PRICE} />
              <Link
                href="/profile"
                className="text-xs uppercase tracking-widest text-party-cream/50 underline underline-offset-4 hover:text-party-cream"
              >
                {t("toProfile")}
              </Link>
            </>
          )}
        </PosterCard>

        <PosterCard className="md:col-span-2">
          <h3 className="font-display mb-4 text-lg uppercase tracking-wide text-party-cream">{t("odds")}</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-widest text-party-cream/50">
                <th className="pb-2 font-normal">{t("rarity")}</th>
                <th className="pb-2 text-right font-normal">{t("chance")}</th>
                <th className="pb-2 text-right font-normal">{t("refund")}</th>
              </tr>
            </thead>
            <tbody>
              {RARITY_ORDER.map((rarity) => (
                <tr key={rarity} className="border-t border-party-cream/10">
                  <td className={clsx("font-display py-2 uppercase tracking-wide", RARITIES[rarity].text)}>
                    {tHats(`rarities.${rarity}`)}
                  </td>
                  <td className="py-2 text-right text-party-cream/80">
                    {Math.round((RARITIES[rarity].weight / totalWeight) * 100)}%
                  </td>
                  <td className="py-2 text-right text-atzar-gold">{RARITIES[rarity].dupeCoins}¤</td>
                </tr>
              ))}
            </tbody>
          </table>
        </PosterCard>
      </div>

      <PosterCard>
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">{t("collection")}</h3>
          {coins !== null && (
            <p className="text-xs uppercase tracking-widest text-atzar-gold">
              {t("collected", { owned: copies.size, total: HATS.length })}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-8">
          {RARITY_ORDER.map((rarity) => (
            <section key={rarity}>
              <h4 className={clsx("mb-3 text-xs uppercase tracking-[0.3em]", RARITIES[rarity].text)}>
                {tHats(`rarities.${rarity}`)}
              </h4>
              <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-8">
                {HATS.filter((hat) => hat.rarity === rarity).map((hat) => {
                  const count = copies.get(hat.id);
                  return (
                    <li
                      key={hat.id}
                      className={clsx(
                        "flex flex-col items-center gap-1 border p-2 text-center",
                        count ? RARITIES[rarity].border : "border-party-cream/10",
                      )}
                    >
                      <Image
                        src={hatImage(hat.id)}
                        alt=""
                        width={56}
                        height={56}
                        unoptimized
                        // Undiscovered hats are shown as silhouettes.
                        className={clsx("h-14 w-14 object-contain", !count && "opacity-20 brightness-0 invert")}
                      />
                      <span className="text-[10px] uppercase tracking-widest text-party-cream/80">
                        {count ? tHats(`names.${hat.id}`) : t("unknown")}
                      </span>
                      {count && count > 1 && (
                        <span className="text-[10px] text-party-cream/50">{t("copies", { count })}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </PosterCard>

      <p className="mt-6 text-xs text-party-cream/40">{t("credits")}</p>
    </div>
  );
}
