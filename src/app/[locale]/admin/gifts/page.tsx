import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin";
import { DataTable, Panel } from "@/components/admin/AdminParts";
import { BulkGiftForm } from "@/components/admin/BulkGiftForm";
import { EventCodeForm } from "@/components/admin/EventCodeForm";

const RECENT = 15;

export default async function AdminGiftsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase } = await requireAdmin(locale);

  const [{ data: citizens }, { data: grants }, { data: codes }, { data: redemptions }] = await Promise.all([
    supabase.from("profiles").select("id, username").order("username"),
    supabase
      .from("coin_transactions")
      .select("*")
      .eq("reason", "event_grant")
      .order("created_at", { ascending: false })
      .limit(RECENT),
    supabase.from("event_codes").select("*").order("created_at", { ascending: false }),
    supabase.from("event_code_redemptions").select("code"),
  ]);
  const t = await getTranslations("admin");
  const usernames = new Map((citizens ?? []).map((c) => [c.id, c.username]));
  const redemptionCounts = new Map<string, number>();
  for (const row of redemptions ?? []) {
    redemptionCounts.set(row.code, (redemptionCounts.get(row.code) ?? 0) + 1);
  }
  const now = new Date().getTime();

  return (
    <>
      <Panel title={t("eventCodes.title")} hint={t("eventCodes.hint")}>
        <EventCodeForm />
      </Panel>
      <Panel title={t("eventCodes.recent")}>
        {(codes ?? []).length === 0 ? (
          <p className="text-sm text-party-cream/50">{t("eventCodes.empty")}</p>
        ) : (
          <DataTable
            head={[
              t("eventCodes.table.code"),
              t("eventCodes.table.reward"),
              t("eventCodes.table.expires"),
              t("eventCodes.table.created"),
              t("eventCodes.table.redemptions"),
            ]}
            align={["left", "left", "left", "left", "right"]}
            rows={(codes ?? []).map((row) => {
              const expired = new Date(row.expires_at).getTime() <= now;
              const reward = [
                row.reward_coins > 0 ? `${row.reward_coins}¤` : null,
                row.reward_crates > 0 ? `${row.reward_crates} ${t("eventCodes.crates").toLowerCase()}` : null,
                row.reward_rolls > 0 ? `${row.reward_rolls} ${t("eventCodes.rolls").toLowerCase()}` : null,
              ]
                .filter(Boolean)
                .join(", ");
              return [
                <span key="code" className="font-display">
                  {row.code}
                </span>,
                reward,
                <span key="expires" className={expired ? "text-party-red" : undefined}>
                  {new Date(row.expires_at).toLocaleString(locale)}
                  {expired ? ` (${t("eventCodes.expired")})` : ""}
                </span>,
                <span key="created" className="whitespace-nowrap text-xs text-party-cream/60">
                  {new Date(row.created_at).toLocaleString(locale)}
                </span>,
                redemptionCounts.get(row.code) ?? 0,
              ];
            })}
          />
        )}
      </Panel>
      <Panel title={t("bulk.title")} hint={t("bulk.hint")}>
        <BulkGiftForm usernames={(citizens ?? []).map((c) => c.username)} />
      </Panel>
      <Panel title={t("bulk.recent")} hint={t("bulk.recentHint")}>
        {(grants ?? []).length === 0 ? (
          <p className="text-sm text-party-cream/50">{t("ledger.empty")}</p>
        ) : (
          <DataTable
            head={[t("ledger.when"), t("ledger.citizen"), t("ledger.amount"), t("ledger.by"), t("ledger.note")]}
            align={["left", "left", "right", "left", "left"]}
            rows={(grants ?? []).map((entry) => [
              <span key="when" className="whitespace-nowrap text-xs text-party-cream/60">
                {new Date(entry.created_at).toLocaleString(locale)}
              </span>,
              usernames.get(entry.user_id) ?? "—",
              <span key="amount" className={entry.amount < 0 ? "text-party-red" : "text-atzar-gold"}>
                {entry.amount > 0 ? "+" : ""}
                {entry.amount}¤
              </span>,
              entry.created_by ? (usernames.get(entry.created_by) ?? "—") : "—",
              entry.note ?? "",
            ])}
          />
        )}
      </Panel>
    </>
  );
}
