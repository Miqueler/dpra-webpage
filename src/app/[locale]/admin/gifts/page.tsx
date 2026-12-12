import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin";
import { DataTable, Panel } from "@/components/admin/AdminParts";
import { BulkGiftForm } from "@/components/admin/BulkGiftForm";

const RECENT = 15;

export default async function AdminGiftsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase } = await requireAdmin(locale);

  const [{ data: citizens }, { data: grants }] = await Promise.all([
    supabase.from("profiles").select("id, username").order("username"),
    supabase
      .from("coin_transactions")
      .select("*")
      .eq("reason", "event_grant")
      .order("created_at", { ascending: false })
      .limit(RECENT),
  ]);
  const t = await getTranslations("admin");
  const usernames = new Map((citizens ?? []).map((c) => [c.id, c.username]));

  return (
    <>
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
