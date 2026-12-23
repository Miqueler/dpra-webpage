import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { SectionHeading } from "@/components/ui/PosterCard";
import { featureOpen } from "@/lib/features";
import { isSymbol } from "@/lib/market/companies";
import { toQuote } from "@/lib/market/format";
import { CompanyLive } from "@/components/market/CompanyLive";
import { MarketNewsList } from "@/components/market/MarketParts";
import { citizenAccount, eventReferences } from "../data";

export default async function CompanyPage({ params }: { params: Promise<{ locale: string; symbol: string }> }) {
  const { locale, symbol: asked } = await params;
  setRequestLocale(locale);
  const symbol = asked.toUpperCase();
  if (!isSymbol(symbol)) notFound();

  const t = await getTranslations("market");
  const supabase = await createClient();
  await supabase.rpc("market_advance");

  const [{ data: auth }, open, overview, history, news, references] = await Promise.all([
    getAuthUser(),
    featureOpen(supabase, "market"),
    supabase.rpc("market_overview"),
    supabase.rpc("market_history", { company: symbol, hours: 24 }),
    supabase
      .from("market_news")
      .select("id, kind, symbol, shock, published_at")
      .eq("symbol", symbol)
      .order("published_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(20),
    eventReferences(supabase),
  ]);
  const row = overview.data?.find((r) => r.symbol === symbol);
  if (!row) notFound();
  const quote = toQuote(row);
  const account = await citizenAccount(supabase, auth.user?.id);
  const held = account?.holdings.find((holding) => holding.symbol === symbol)?.shares ?? 0;
  const name = t(`companies.${symbol}.name`);

  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
      <Link
        href="/games/market"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {t("company.back")}
      </Link>
      <SectionHeading eyebrow={`${symbol} · ${t(`sectors.${quote.sector}`)}`} title={name} />
      <p className="mb-8 max-w-3xl text-party-cream/70">{t(`companies.${symbol}.about`)}</p>

      <CompanyLive
        initialQuote={quote}
        initialHistory={(history.data ?? []).map((p) => ({ at: p.recorded_at, price: Number(p.price) }))}
        coins={account?.coins ?? null}
        held={held}
        tradeClosed={
          !account ? (
            <p className="border border-party-cream/15 bg-party-black-soft p-4 text-sm text-party-cream/70">
              {t("loggedOut")}{" "}
              <Link href="/login" className="text-party-red underline underline-offset-4">
                {t("login")}
              </Link>
            </p>
          ) : !open ? (
            <p className="border border-party-red/60 p-4 text-sm text-party-red">{t("closed")}</p>
          ) : undefined
        }
      />

      <section aria-labelledby="company-news" className="mt-12 max-w-3xl">
        <h2 id="company-news" className="font-display mb-3 text-xl uppercase tracking-wide text-party-cream">
          {t("company.news", { company: name })}
        </h2>
        <MarketNewsList
          items={news.data ?? []}
          references={references}
          emptyText={t("company.noNews", { company: name })}
        />
      </section>
    </div>
  );
}
