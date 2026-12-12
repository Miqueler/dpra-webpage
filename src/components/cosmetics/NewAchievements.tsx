import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { stickerById } from "@/lib/cosmetics/catalog";
import { StickerArt } from "@/components/cosmetics/StickerArt";

/** The achievements a play has just earned, with a way to the rest. */
export function NewAchievements({ ids }: { ids: string[] }) {
  const t = useTranslations("games.stickers");
  const stickers = ids.map(stickerById).filter((s) => s !== undefined);
  if (stickers.length === 0) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-4 border border-atzar-gold/50 bg-atzar-gold/10 px-4 py-3"
    >
      <span className="text-xs uppercase tracking-widest text-atzar-gold">
        {t("earned", { count: stickers.length })}
      </span>
      {stickers.map((sticker) => (
        <span key={sticker.id} className="flex items-center gap-2">
          <StickerArt art={sticker.art} className="h-12 w-12" />
          <span className="font-display text-sm uppercase tracking-wide text-party-cream">
            {t(`items.${sticker.id}.name`)}
          </span>
        </span>
      ))}
      <Link
        href="/games/achievements"
        className="text-xs uppercase tracking-widest text-party-cream/60 underline underline-offset-4 hover:text-party-cream"
      >
        {t("album.toAlbum")}
      </Link>
    </div>
  );
}
