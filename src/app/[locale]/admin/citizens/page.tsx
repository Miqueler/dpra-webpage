import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin";
import { Panel } from "@/components/admin/AdminParts";
import { CitizenRegister } from "@/components/admin/CitizenRegister";

export default async function AdminCitizensPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase } = await requireAdmin(locale);

  const [{ data: citizens, error }, { data: editors }] = await Promise.all([
    supabase.rpc("admin_citizens"),
    supabase.from("bulletin_editors").select("user_id"),
  ]);
  const t = await getTranslations("admin");
  const tRanks = await getTranslations("common.ranks");
  const editorIds = new Set((editors ?? []).map((row) => row.user_id));

  return (
    <Panel title={t("register.title")} hint={t("register.hint")}>
      {error && (
        <p className="py-4 text-sm text-party-red">
          {t("register.loadError")} {error.message}
        </p>
      )}
      <CitizenRegister
        locale={locale}
        rows={(citizens ?? []).map((c) => ({
          id: c.id,
          username: c.username,
          email: c.email,
          rank: tRanks(c.rank),
          coins: c.coins,
          plays: c.plays,
          isAdmin: c.is_admin,
          isEditor: editorIds.has(c.id),
          createdAt: c.created_at,
          lastSignInAt: c.last_sign_in_at,
        }))}
      />
    </Panel>
  );
}
