"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { hatById, hatImage, RARITIES, RARITY_ORDER, type Rarity, type WornHat } from "@/lib/cosmetics/hats";
import { Avatar } from "@/components/cosmetics/Avatar";
import { HatListingButton } from "./HatListingButton";

export type MarketListingRow = {
  id: string;
  hat: string;
  price: number;
  sellerId: string;
  sellerUsername: string;
  sellerAvatarUrl: string | null;
  sellerHat: WornHat | null;
  isOwn: boolean;
};

/** The hat market's listings, searchable by name and filterable by rarity. */
export function HatMarketList({
  listings,
  coins,
  isAdmin,
  isClosed,
}: {
  listings: MarketListingRow[];
  coins: number;
  isAdmin: boolean;
  isClosed: boolean;
}) {
  const t = useTranslations("games.exchange");
  const tHats = useTranslations("games.hats");
  const [query, setQuery] = useState("");
  const [rarity, setRarity] = useState<Rarity | "all">("all");

  const priceLabel = (price: number) =>
    price > 0 ? t("listing.price", { coins: price }) : price === 0 ? t("listing.free") : t("listing.paid", { coins: -price });

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter((listing) => {
      const def = hatById(listing.hat);
      if (!def) return false;
      if (rarity !== "all" && def.rarity !== rarity) return false;
      return !q || tHats(`names.${listing.hat}`).toLowerCase().includes(q) || listing.sellerUsername.toLowerCase().includes(q);
    });
  }, [listings, query, rarity, tHats]);

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("market.search")}
          aria-label={t("market.search")}
          className="min-w-0 flex-1 border border-party-cream/30 bg-party-black px-3 py-2 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none"
        />
        <select
          value={rarity}
          onChange={(e) => setRarity(e.target.value as Rarity | "all")}
          className="border border-party-cream/30 bg-party-black px-2 py-2 text-xs uppercase tracking-wide text-party-cream focus:border-party-red focus:outline-none"
        >
          <option value="all">{t("allRarities")}</option>
          {RARITY_ORDER.map((r) => (
            <option key={r} value={r}>
              {tHats(`rarities.${r}`)}
            </option>
          ))}
        </select>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-party-cream/60">{listings.length === 0 ? t("market.empty") : t("market.noMatches")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((listing) => {
            const hat = hatById(listing.hat)!;
            const name = tHats(`names.${listing.hat}`);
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
                      src={listing.sellerAvatarUrl}
                      username={listing.sellerUsername}
                      hat={listing.sellerHat}
                      size={20}
                    />
                    {listing.isOwn ? t("listing.yours") : listing.sellerUsername}
                  </p>
                </div>
                {listing.isOwn || isAdmin ? (
                  <div className="flex flex-col items-end gap-2">
                    {!listing.isOwn && !isClosed && (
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
    </div>
  );
}
