import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { SectionHeading } from "@/components/ui/PosterCard";
import { ApiKeys } from "@/components/market/ApiKeys";

/** The endpoints, as in src/app/api/v1 and guide/11-market-bots.md. */
const ENDPOINTS = [
  ["GET", "/api/v1/me", "me"],
  ["GET", "/api/v1/market", "market"],
  ["GET", "/api/v1/market/{symbol}", "company"],
  ["GET", "/api/v1/market/{symbol}/history?hours=24", "history"],
  ["GET", "/api/v1/news?symbol=&limit=20&before=", "news"],
  ["GET", "/api/v1/portfolio", "portfolio"],
  ["GET", "/api/v1/trades?limit=50&before=", "trades"],
  ["POST", "/api/v1/orders", "orders"],
  ["GET", "/api/v1/leaderboard?limit=10", "leaderboard"],
] as const;

/** The SDKs' repository: TypeScript, Python and C++ (guide/11-market-bots.md). */
const SDK_URL = "https://github.com/Reivaxmar/DPRA-Stock";
const SANDBOX_URL = `${SDK_URL}/blob/main/docs/sandbox.md`;

export default async function MarketBotsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("market.bots");
  const supabase = await createClient();
  const { data: auth } = await getAuthUser();
  const { data: keys } = auth.user
    ? await supabase
        .from("api_keys")
        .select("id, name, prefix, can_trade, created_at, last_used_at")
        .eq("user_id", auth.user.id)
        .order("created_at")
    : { data: null };
  // The address bots call: this site's.
  const head = await headers();
  const host = head.get("x-forwarded-host") ?? head.get("host") ?? "dpra.example.com";
  const origin = `${head.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;

  const curl = `curl -H "Authorization: Bearer dpra_…" ${origin}/api/v1/market

curl -X POST -H "Authorization: Bearer dpra_…" -H "Content-Type: application/json" \\
  -d '{"symbol":"TLSC","side":"buy","shares":5}' ${origin}/api/v1/orders`;

  const sdk = `git clone ${SDK_URL}.git && cd DPRA-Stock/typescript
npm install && npm run build

export DPRA_URL=${origin}
export DPRA_API_KEY=dpra_…`;

  const bot = `import { DpraMarket, affordableShares, runBot } from "dpra-market";

const market = DpraMarket.fromEnv(); // DPRA_API_KEY and DPRA_URL

await runBot({
  client: market,
  async tick(m) {
    const { companies } = await m.market();
    const { coins } = await m.portfolio();
    const tlsc = companies.find((c) => c.symbol === "TLSC")!;
    if (tlsc.day_ago && tlsc.price < tlsc.day_ago * 0.95) {
      await m.buy("TLSC", affordableShares(tlsc, coins / 10));
    }
  },
});`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-8">
      <Link
        href="/games/market"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {t("back")}
      </Link>
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-8 max-w-3xl text-party-cream/70">{t("intro")}</p>

      <section aria-labelledby="keys-title" className="mb-12">
        <h2 id="keys-title" className="font-display mb-1 text-xl uppercase tracking-wide text-party-cream">
          {t("keys.title")}
        </h2>
        <p className="mb-4 text-sm text-party-cream/60">{t("keys.hint")}</p>
        {auth.user ? (
          <ApiKeys keys={keys ?? []} />
        ) : (
          <p className="text-sm text-party-cream/70">
            {t("loggedOut")}{" "}
            <Link href="/login" className="text-party-red underline underline-offset-4">
              {t("login")}
            </Link>
          </p>
        )}
      </section>

      <section aria-labelledby="start-title" className="mb-12">
        <h2 id="start-title" className="font-display mb-3 text-xl uppercase tracking-wide text-party-cream">
          {t("start.title")}
        </h2>
        <p className="mb-2 text-sm text-party-cream/70">
          {t("start.sdk")}{" "}
          <a href={SDK_URL} className="text-party-red underline underline-offset-4" target="_blank" rel="noreferrer">
            {t("start.sdkLink")}
          </a>
        </p>
        <p className="mb-2 text-sm text-party-cream/70">{t("start.install")}</p>
        <pre className="mb-4 overflow-x-auto border border-party-cream/15 bg-party-black p-3 text-xs text-party-cream/90">
          <code>{sdk}</code>
        </pre>
        <p className="mb-2 text-sm text-party-cream/70">{t("start.bot")}</p>
        <pre className="mb-4 overflow-x-auto border border-party-cream/15 bg-party-black p-3 text-xs text-party-cream/90">
          <code>{bot}</code>
        </pre>
        <p className="mb-6 text-sm text-party-cream/70">
          {t("start.sandbox")}{" "}
          <a href={SANDBOX_URL} className="text-party-red underline underline-offset-4" target="_blank" rel="noreferrer">
            {t("start.sandboxLink")}
          </a>
        </p>
        <p className="mb-2 text-sm text-party-cream/70">{t("start.http")}</p>
        <pre className="overflow-x-auto border border-party-cream/15 bg-party-black p-3 text-xs text-party-cream/90">
          <code>{curl}</code>
        </pre>
      </section>

      <section aria-labelledby="endpoints-title" className="mb-12">
        <h2 id="endpoints-title" className="font-display mb-3 text-xl uppercase tracking-wide text-party-cream">
          {t("endpoints.title")}
        </h2>
        <dl className="divide-y divide-party-cream/10 border border-party-cream/15 text-sm">
          {ENDPOINTS.map(([method, path, id]) => (
            <div key={id} className="grid gap-1 px-3 py-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
              <dt className="break-all font-mono text-xs text-party-cream">
                <span className={method === "POST" ? "text-atzar-gold" : "text-party-cream/50"}>{method}</span> {path}
              </dt>
              <dd className="text-party-cream/70">
                {t(`endpoints.${id}`)}
                {id === "orders" && (
                  <code className="mt-1 block break-all text-xs text-party-cream/90">
                    {'{"symbol": "TLSC", "side": "buy" | "sell", "shares": 5}'}
                  </code>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="rules-title">
        <h2 id="rules-title" className="font-display mb-3 text-xl uppercase tracking-wide text-party-cream">
          {t("rules.title")}
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-party-cream/70">
          <li>{t("rules.limit")}</li>
          <li>{t("rules.same")}</li>
          <li>{t("rules.secret")}</li>
          <li>
            {t("rules.errors")}{" "}
            <code className="text-xs text-party-cream/90">{'{"error": "insufficient_coins", "message": "…"}'}</code>
          </li>
        </ul>
      </section>
    </div>
  );
}
