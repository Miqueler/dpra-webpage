import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin";
import { DataTable, Panel } from "@/components/admin/AdminParts";
import { RollsTable } from "@/components/admin/RollsTable";
import type { CoinReason } from "@/types/database";

const LEDGER_LIMIT = 50;
const ROLLS_LIMIT = 25;

const REASONS = [
  "signup_bonus",
  "daily_bonus",
  "invite_bonus",
  "admin_grant",
  "event_grant",
  "roll_purchase",
  "game_reward",
  "streak_bonus",
  "sticker_purchase",
  "lootbox_purchase",
  "hat_duplicate",
  "lootbox_gift",
  "stock_purchase",
  "stock_sale",
  "hat_purchase",
  "hat_sale",
  "hat_listing",
  "practice_reward",
  "roll_prize",
  "roll_champion",
  "proposal_reward",
] as const satisfies readonly CoinReason[];

export default async function AdminActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ reason?: string | string[] }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase } = await requireAdmin(locale);
  const asked = (await searchParams).reason;
  const reason = REASONS.find((r) => r === asked) ?? null;

  let ledgerQuery = supabase
    .from("coin_transactions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(LEDGER_LIMIT);
  if (reason) ledgerQuery = ledgerQuery.eq("reason", reason);

  const [{ data: ledger }, { data: rolls }, { data: people }] = await Promise.all([
    ledgerQuery,
    supabase.from("rng_sessions").select("*").order("played_at", { ascending: false }).limit(ROLLS_LIMIT),
    supabase.from("profiles").select("id, username"),
  ]);
  const t = await getTranslations("admin");
  const usernames = new Map((people ?? []).map((p) => [p.id, p.username]));

  const chip = (active: boolean) =>
    clsx(
      "border px-2 py-1 text-[11px] uppercase tracking-widest",
      active
        ? "border-party-red bg-party-red text-party-cream"
        : "border-party-cream/20 text-party-cream/60 hover:text-party-cream",
    );

  return (
    <>
      <Panel title={t("ledger.title")} hint={t("activity.ledgerHint", { count: LEDGER_LIMIT })}>
        <nav aria-label={t("activity.filter")} className="mb-4 flex flex-wrap gap-1">
          <Link href="/admin/activity" className={chip(reason === null)} aria-current={reason === null ? "true" : undefined}>
            {t("activity.all")}
          </Link>
          {REASONS.map((r) => (
            <Link
              key={r}
              href={`/admin/activity?reason=${r}`}
              className={chip(reason === r)}
              aria-current={reason === r ? "true" : undefined}
            >
              {t(`reasons.${r}`)}
            </Link>
          ))}
        </nav>
        {(ledger ?? []).length === 0 ? (
          <p className="py-6 text-sm text-party-cream/50">{t("ledger.empty")}</p>
        ) : (
          <DataTable
            minWidth={640}
            head={[t("ledger.when"), t("ledger.citizen"), t("ledger.amount"), t("ledger.reason"), t("ledger.by"), t("ledger.note")]}
            align={["left", "left", "right", "left", "left", "left"]}
            rows={(ledger ?? []).map((entry) => [
              <span key="when" className="whitespace-nowrap text-xs text-party-cream/60">
                {new Date(entry.created_at).toLocaleString(locale)}
              </span>,
              <Link key="who" href={`/admin/citizens/${entry.user_id}`} className="font-display text-party-cream hover:text-party-red">
                {usernames.get(entry.user_id) ?? "—"}
              </Link>,
              <span key="amount" className={entry.amount < 0 ? "text-party-red" : "text-atzar-gold"}>
                {entry.amount > 0 ? "+" : ""}
                {entry.amount}¤
              </span>,
              <span key="reason" className="text-xs uppercase tracking-wide">
                {t(`reasons.${entry.reason}`)}
              </span>,
              entry.created_by ? (usernames.get(entry.created_by) ?? "—") : "—",
              entry.note ?? "",
            ])}
          />
        )}
      </Panel>

      <Panel title={t("rolls.title")}>
        {(rolls ?? []).length === 0 ? (
          <p className="py-6 text-sm text-party-cream/50">{t("rolls.empty")}</p>
        ) : (
          <RollsTable rolls={rolls ?? []} usernames={usernames} />
        )}
      </Panel>
    </>
  );
}
