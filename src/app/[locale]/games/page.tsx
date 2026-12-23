import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { computeStreak } from "@/lib/atzar/streak";
import { gameDay, puzzleNumber } from "@/lib/games/day";
import { GAME_SLUGS, type GameSlug } from "@/lib/games/registry";
import { SectionHeading } from "@/components/ui/PosterCard";
import { AtzarMark } from "@/components/atzar/AtzarMark";
import { stickerById } from "@/lib/cosmetics/catalog";
import { StickerArt } from "@/components/cosmetics/StickerArt";
import Image from "next/image";
import { hatImage } from "@/lib/cosmetics/hats";
import { closedFeatures } from "@/lib/features";

/** The cards for the cosmetics pages, after the games. */
const HUB = {
  achievements: { title: "stickers.hub.album", body: "stickers.hub.albumBody" },
  shop: { title: "stickers.hub.shop", body: "stickers.hub.shopBody" },
  lootbox: { title: "stickers.hub.crates", body: "stickers.hub.cratesBody" },
  hats: { title: "stickers.hub.exchange", body: "stickers.hub.exchangeBody" },
} as const;
import { outcomeLabel } from "@/components/games/outcome";

export default async function GamesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("games");
  const tMarket = await getTranslations("market");
  const supabase = await createClient();
  const { data: auth } = await getAuthUser();
  const day = gameDay();
  const closed = await closedFeatures(supabase);

  type Row = { game: GameSlug; day: string; status: "playing" | "won" | "lost"; score: number | null };
  let rows: Row[] = [];
  if (auth.user) {
    const { data } = await supabase
      .from("game_sessions")
      .select("game, day, status, score")
      .eq("user_id", auth.user.id)
      .order("day", { ascending: false })
      .limit(1200);
    rows = (data ?? []) as Row[];
  }

  // Crates gifted to this citizen and not opened yet, flagged on the Supply crates card.
  let gifts = 0;
  if (auth.user) {
    const { count } = await supabase
      .from("lootbox_gifts")
      .select("id", { count: "exact", head: true })
      .eq("recipient", auth.user.id)
      .is("opened_at", null);
    gifts = count ?? 0;
  }

  function status(slug: GameSlug) {
    const today = rows.find((r) => r.game === slug && r.day === day);
    if (!auth.user) return null;
    if (!today) return t("hub.notPlayed");
    if (today.status === "playing") return t("hub.inProgress");
    return `${t(today.status === "won" ? "hub.won" : "hub.done")} · ${outcomeLabel(slug, today.status, today.score)}`;
  }
  const streak = (slug: GameSlug) =>
    computeStreak(
      rows.filter((r) => r.game === slug && r.status === "won").map((r) => r.day),
      day,
    );

  const card =
    "propaganda-grain group relative flex h-full flex-col gap-3 border bg-party-black-soft p-6 transition-colors";

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("hub.eyebrow")} title={t("hub.title")} />
      <p className="mb-10 max-w-2xl text-party-cream/70">
        {t("hub.intro", { number: puzzleNumber(day) })}
      </p>
      <p className="-mt-6 mb-10 max-w-2xl text-sm text-atzar-gold">{t("hub.rewards")}</p>

      <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        <li>
          <Link href="/atzar" className={`${card} border-atzar-gold/40 hover:border-atzar-gold`}>
            <AtzarMark className="h-8 w-8 text-atzar-gold-bright" />
            <span className="font-display text-2xl uppercase tracking-[0.2em] text-atzar-gold-bright">
              {t("atzar.name")}
            </span>
            <span className="text-xs uppercase tracking-widest text-atzar-gold/70">
              {t("atzar.tagline")}
            </span>
            <span className="flex-1 text-sm text-party-cream/70">{t("atzar.summary")}</span>
          </Link>
        </li>
        {GAME_SLUGS.map((slug) => {
          const s = closed.has(slug) ? t("hub.closed") : status(slug);
          const days = auth.user ? streak(slug) : 0;
          return (
            <li key={slug}>
              <Link href={`/games/${slug}`} className={`${card} border-party-cream/20 hover:border-party-red`}>
                <span className="font-display text-2xl uppercase tracking-wide text-party-cream group-hover:text-party-red">
                  {t(`${slug}.name`)}
                </span>
                <span className="text-xs uppercase tracking-widest text-party-red">
                  {t(`${slug}.tagline`)}
                </span>
                <span className="flex-1 text-sm text-party-cream/70">{t(`${slug}.summary`)}</span>
                {s && (
                  <span className="flex flex-wrap justify-between gap-2 border-t border-party-cream/10 pt-3 text-xs uppercase tracking-widest text-party-cream/60">
                    <span>{s}</span>
                    {days > 0 && <span className="text-atzar-gold">{t("screen.streak", { count: days })}</span>}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
        <li>
          <Link href="/games/market" className={`${card} border-atzar-gold/30 hover:border-atzar-gold`}>
            <span className="flex items-center gap-3">
              <svg viewBox="0 0 40 40" aria-hidden className="h-10 w-10">
                <path d="M4 34h32" className="stroke-party-cream/40" strokeWidth={2} />
                <path
                  d="M5 27l8-9 7 5 8-12 7 4"
                  fill="none"
                  className="stroke-atzar-gold-bright"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="font-display text-2xl uppercase tracking-wide text-atzar-gold-bright">
                {tMarket("hub.title")}
              </span>
            </span>
            <span className="flex-1 text-sm text-party-cream/70">{tMarket("hub.body")}</span>
            {closed.has("market") && (
              <span className="border-t border-party-cream/10 pt-3 text-xs uppercase tracking-widest text-party-cream/60">
                {t("hub.closed")}
              </span>
            )}
          </Link>
        </li>
        {(["achievements", "shop", "lootbox", "hats"] as const).map((page) => (
          <li key={page}>
            <Link
              href={`/games/${page}`}
              className={`${card} ${
                page === "lootbox" && gifts > 0
                  ? "border-party-red"
                  : "border-atzar-gold/30 hover:border-atzar-gold"
              }`}
            >
              {page === "lootbox" && gifts > 0 && (
                <span
                  aria-hidden
                  className="absolute -right-2 -top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-party-red px-2 font-display text-sm text-party-cream shadow-lg"
                >
                  <span className="absolute inset-0 animate-ping rounded-full bg-party-red opacity-60" />
                  <span className="relative">{gifts}</span>
                </span>
              )}
              <span className="flex items-center gap-3">
                {page === "lootbox" || page === "hats" ? (
                  <Image
                    src={hatImage(page === "hats" ? "top-hat" : "ushanka")}
                    alt=""
                    width={40}
                    height={40}
                    unoptimized
                    className="h-10 w-10"
                  />
                ) : (
                  <StickerArt
                    art={(page === "shop" ? stickerById("pi") : stickerById("op-add"))!.art}
                    className="h-10 w-10"
                  />
                )}
                <span className="font-display text-2xl uppercase tracking-wide text-atzar-gold-bright">
                  {t(HUB[page].title)}
                </span>
              </span>
              <span className="flex-1 text-sm text-party-cream/70">{t(HUB[page].body)}</span>
              {page === "lootbox" && gifts > 0 && (
                <span className="border-t border-party-cream/10 pt-3 text-xs uppercase tracking-widest text-party-red">
                  {t("stickers.hub.cratesGifts", { count: gifts })}
                </span>
              )}
              {page === "hats" && closed.has("hat_exchange") && (
                <span className="border-t border-party-cream/10 pt-3 text-xs uppercase tracking-widest text-party-cream/60">
                  {t("hub.closed")}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
