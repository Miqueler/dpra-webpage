import Image from "next/image";
import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { HATS, RARITIES, RARITY_ORDER, hatById, hatImage } from "@/lib/cosmetics/hats";
import { closedFeatures } from "@/lib/features";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { Avatar } from "@/components/cosmetics/Avatar";
import { HatCrafter, type SpareHat } from "@/components/cosmetics/HatCrafter";
import { SellHatForm } from "@/components/cosmetics/SellHatForm";
import { HatListingButton } from "@/components/cosmetics/HatListingButton";
import { wornHats } from "@/lib/cosmetics/worn";

/** Listings shown on the market. */
const MARKET_LIMIT = 200;

export default async function HatExchangePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("games.exchange");
  const tHats = await getTranslations("games.hats");
  const tBack = await getTranslations("games.stickers.album");
  const supabase = await createClient();
  const [{ data: auth }, closed] = await Promise.all([getAuthUser(), closedFeatures(supabase)]);

  const back = (
    <Link
      href="/games"
      className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
    >
      ← {tBack("back")}
    </Link>
  );

  if (!auth.user) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
        {back}
        <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
        <PosterCard>
          <p className="text-sm text-party-cream/70">
            {t("loggedOut")}{" "}
            <Link href="/login" className="text-party-red underline underline-offset-4">
              {t("login")}
            </Link>
          </p>
        </PosterCard>
      </div>
    );
  }

  const me = auth.user.id;
  const [{ data: profile }, { data: mine }, { data: listingRows }] = await Promise.all([
    supabase.from("profiles").select("coins, is_admin").eq("id", me).single(),
    supabase.from("citizen_hats").select("hat, copies").eq("user_id", me),
    supabase.from("hat_listings").select("*").order("created_at", { ascending: false }).limit(MARKET_LIMIT),
  ]);
  const coins = profile?.coins ?? 0;
  const isAdmin = Boolean(profile?.is_admin);
  const listings = (listingRows ?? []).filter((l) => hatById(l.hat));

  // The rarer hats first, then by name.
  const rank = (hat: string) => RARITY_ORDER.indexOf(hatById(hat)?.rarity ?? "common");
  const owned = (mine ?? [])
    .filter((h) => hatById(h.hat))
    .sort((a, b) => rank(b.hat) - rank(a.hat) || HATS.findIndex((h) => h.id === a.hat) - HATS.findIndex((h) => h.id === b.hat));
  const spares: SpareHat[] = owned
    .filter((h) => h.copies > 1 && hatById(h.hat)!.rarity !== "legendary")
    .map((h) => ({ hat: h.hat, rarity: hatById(h.hat)!.rarity, spare: h.copies - 1 }))
    .reverse();

  const sellerIds = [...new Set(listings.map((l) => l.seller))];
  const [{ data: sellers }, hats] = await Promise.all([
    sellerIds.length
      ? supabase.from("profiles").select("id, username, avatar_url").in("id", sellerIds)
      : Promise.resolve({ data: [] as { id: string; username: string; avatar_url: string | null }[] }),
    wornHats(supabase, sellerIds),
  ]);
  const seller = new Map((sellers ?? []).map((s) => [s.id, s]));
  const isClosed = closed.has("hat_exchange");

  const priceLabel = (price: number) =>
    price > 0 ? t("listing.price", { coins: price }) : price === 0 ? t("listing.free") : t("listing.paid", { coins: -price });

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      {back}
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-4 max-w-2xl text-party-cream/70">{t("intro")}</p>
      <p className="font-display mb-8 text-lg uppercase tracking-widest text-atzar-gold">{t("balance", { coins })}</p>
      {isClosed && (
        <PosterCard className="mb-8">
          <p className="text-sm text-party-red">{t("closed")}</p>
        </PosterCard>
      )}

      {!isClosed && (
        <PosterCard className="mb-8">
          <h3 className="font-display mb-1 text-xl uppercase tracking-wide text-party-cream">{t("craft.title")}</h3>
          <p className="mb-6 text-sm text-party-cream/60">{t("craft.intro")}</p>
          <HatCrafter spares={spares} />
        </PosterCard>
      )}

      <PosterCard className="mb-8">
        <h3 className="font-display mb-1 text-xl uppercase tracking-wide text-party-cream">{t("sell.title")}</h3>
        <p className="mb-6 text-sm text-party-cream/60">{t("sell.intro")}</p>
        {isClosed ? (
          <p className="text-sm text-party-cream/50">{t("closedShort")}</p>
        ) : (
          <SellHatForm owned={owned.map(({ hat, copies }) => ({ hat, copies }))} />
        )}
      </PosterCard>

      <section>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">{t("market.title")}</h3>
          <p className="text-xs uppercase tracking-widest text-party-cream/50">
            {t("market.count", { count: listings.length })}
          </p>
        </div>
        {listings.length === 0 ? (
          <PosterCard>
            <p className="text-sm text-party-cream/60">{t("market.empty")}</p>
          </PosterCard>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {listings.map((listing) => {
              const hat = hatById(listing.hat)!;
              const name = tHats(`names.${hat.id}`);
              const by = seller.get(listing.seller);
              const own = listing.seller === me;
              return (
                <li
                  key={listing.id}
                  className={clsx("flex items-center gap-4 border bg-party-black-soft p-3", RARITIES[hat.rarity].border)}
                >
                  <Image src={hatImage(hat.id)} alt="" width={56} height={56} unoptimized className="h-14 w-14 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-party-cream">{name}</p>
                    <p className={clsx("text-[10px] uppercase tracking-[0.3em]", RARITIES[hat.rarity].text)}>
                      {tHats(`rarities.${hat.rarity}`)}
                    </p>
                    <p
                      className={clsx(
                        "font-display mt-1 text-sm",
                        listing.price < 0 ? "text-emerald-300" : "text-atzar-gold",
                      )}
                    >
                      {priceLabel(listing.price)}
                    </p>
                    <p className="mt-1 flex items-center gap-2 truncate text-xs text-party-cream/50">
                      <Avatar
                        src={by?.avatar_url ?? null}
                        username={by?.username ?? "?"}
                        hat={hats.get(listing.seller) ?? null}
                        size={20}
                      />
                      {own ? t("listing.yours") : (by?.username ?? "—")}
                    </p>
                  </div>
                  {own || isAdmin ? (
                    <div className="flex flex-col items-end gap-2">
                      {!own && !isClosed && (
                        <HatListingButton
                          listing={listing.id}
                          name={name}
                          price={listing.price}
                          action="buy"
                          affordable={coins >= listing.price}
                        />
                      )}
                      <HatListingButton listing={listing.id} name={name} price={listing.price} action="withdraw" />
                    </div>
                  ) : (
                    !isClosed && (
                      <HatListingButton
                        listing={listing.id}
                        name={name}
                        price={listing.price}
                        action="buy"
                        affordable={coins >= listing.price}
                      />
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
