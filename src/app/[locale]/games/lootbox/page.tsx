import Image from "next/image";
import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { FINISHES, FINISH_ORDER, HATS, LOOTBOX_PRICE, RARITIES, RARITY_ORDER, hatImage } from "@/lib/cosmetics/hats";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { LootboxOpener } from "@/components/cosmetics/LootboxOpener";
import { GiftLootboxForm } from "@/components/cosmetics/GiftLootboxForm";
import { closedFeatures } from "@/lib/features";

export default async function LootboxPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("games.lootbox");
  const tHats = await getTranslations("games.hats");
  const tBack = await getTranslations("games.stickers.album");
  const supabase = await createClient();
  const [{ data: auth }, closed] = await Promise.all([getAuthUser(), closedFeatures(supabase)]);

  let coins: number | null = null;
  let copies = new Map<string, number>();
  // The finishes found for each hat.
  const found = new Map<string, Set<string>>();
  // Crates gifted to this citizen and not opened yet, and who they came from.
  let gifts = 0;
  let givers: string[] = [];
  let sent = 0;
  let friends: string[] = [];
  if (auth.user) {
    const me = auth.user.id;
    const [{ data: profile }, { data: hats }, { data: giftRows }, { data: friendRows }, { data: finishRows }] = await Promise.all([
      supabase.from("profiles").select("coins").eq("id", me).single(),
      supabase.from("citizen_hats").select("hat, copies").eq("user_id", me),
      supabase
        .from("lootbox_gifts")
        .select("recipient, sender, from_admin, opened_at")
        .or(`recipient.eq.${me},sender.eq.${me}`),
      supabase.from("friendships").select("user_id, friend_id").eq("status", "accepted").or(`user_id.eq.${me},friend_id.eq.${me}`),
      supabase.from("citizen_hat_finishes").select("hat, finish").eq("user_id", me),
    ]);
    coins = profile?.coins ?? 0;
    copies = new Map((hats ?? []).map((h) => [h.hat, h.copies]));
    for (const row of finishRows ?? []) found.set(row.hat, (found.get(row.hat) ?? new Set()).add(row.finish));

    const waiting = (giftRows ?? []).filter((g) => g.recipient === me && g.opened_at === null);
    gifts = waiting.length;
    sent = (giftRows ?? []).filter((g) => g.sender === me && !g.from_admin).length;
    const friendIds = (friendRows ?? []).map((f) => (f.user_id === me ? f.friend_id : f.user_id));
    const senderIds = waiting.filter((g) => !g.from_admin && g.sender).map((g) => g.sender as string);
    const ids = [...new Set([...friendIds, ...senderIds])];
    const { data: people } = ids.length
      ? await supabase.from("profiles").select("id, username").in("id", ids)
      : { data: [] };
    const username = new Map((people ?? []).map((p) => [p.id, p.username]));
    friends = friendIds.map((id) => username.get(id)).filter((n): n is string => !!n).sort();
    givers = [
      ...new Set(
        waiting.map((g) => (g.from_admin ? t("fromAdmin") : ((g.sender && username.get(g.sender)) ?? "—"))),
      ),
    ];
  }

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

      <PosterCard className="mb-8 flex flex-col items-center justify-center gap-4 border-atzar-gold/40">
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
            {gifts > 0 && (
              <div className="text-center">
                <p className="font-display text-sm uppercase tracking-widest text-party-red">{t("gifts", { count: gifts })}</p>
                <p className="text-xs text-party-cream/60">{t("giftsFrom", { names: givers.join(", ") })}</p>
              </div>
            )}
            {closed.has("lootboxes") ? (
              <p className="max-w-md text-center text-sm text-party-red">{t("closed")}</p>
            ) : (
              <LootboxOpener affordable={coins >= LOOTBOX_PRICE} gifts={gifts} />
            )}
            <Link
              href="/profile"
              className="text-xs uppercase tracking-widest text-party-cream/50 underline underline-offset-4 hover:text-party-cream"
            >
              {t("toProfile")}
            </Link>
          </>
        )}
      </PosterCard>

      {coins !== null && (
        <PosterCard className="mb-8 flex justify-center">
          {closed.has("gifting") ? (
            <p className="text-sm text-party-red">{t("giftingClosed")}</p>
          ) : (
            <GiftLootboxForm affordable={coins >= LOOTBOX_PRICE} friends={friends} sent={sent} />
          )}
        </PosterCard>
      )}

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
                      {FINISH_ORDER.filter((finish) => found.get(hat.id)?.has(finish)).map((finish) => (
                        <span key={finish} className={clsx("text-[9px] uppercase tracking-widest", FINISHES[finish].text)}>
                          ✦ {tHats(`finishes.${finish}.label`)}
                        </span>
                      ))}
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
