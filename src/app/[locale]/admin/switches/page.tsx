import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin";
import { FEATURES } from "@/lib/features";
import { isGameSlug } from "@/lib/games/registry";
import { Panel } from "@/components/admin/AdminParts";
import { FeatureSwitch } from "@/components/admin/FeatureSwitch";
import { OnlineMachineToggle } from "@/components/admin/OnlineMachineToggle";
import { EmailLoginToggle } from "@/components/admin/EmailLoginToggle";
import type { Feature } from "@/types/database";

const GROUPS: { key: "games" | "economy"; features: Feature[] }[] = [
  { key: "games", features: FEATURES.filter((f) => isGameSlug(f)) },
  { key: "economy", features: FEATURES.filter((f) => !isGameSlug(f)) },
];

export default async function AdminSwitchesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase } = await requireAdmin(locale);

  const [{ data: switches }, { data: atzar }, { data: auth }, { data: people }] = await Promise.all([
    supabase.from("feature_switches").select("*"),
    supabase.from("atzar_settings").select("online_enabled").maybeSingle(),
    supabase.from("auth_settings").select("email_login_enabled").maybeSingle(),
    supabase.from("profiles").select("id, username").eq("is_admin", true),
  ]);
  const t = await getTranslations("admin");
  const tGames = await getTranslations("games");
  const byFeature = new Map((switches ?? []).map((row) => [row.feature, row]));
  const admins = new Map((people ?? []).map((p) => [p.id, p.username]));

  const name = (feature: Feature) =>
    isGameSlug(feature) ? tGames(`${feature}.name`) : t(`switches.names.${feature}`);

  return (
    <>
      <p className="mb-8 max-w-2xl text-sm text-party-cream/60">{t("switches.hint")}</p>
      {GROUPS.map((group) => (
        <Panel key={group.key} title={t(`switches.groups.${group.key}`)}>
          <ul className="-mt-4">
            {group.features.map((feature) => {
              const row = byFeature.get(feature);
              return (
                <FeatureSwitch
                  key={feature}
                  feature={feature}
                  name={name(feature)}
                  enabled={row?.enabled ?? true}
                  changed={
                    row?.updated_by
                      ? t("switches.changed", {
                          date: new Date(row.updated_at).toLocaleString(locale),
                          by: admins.get(row.updated_by) ?? "—",
                        })
                      : undefined
                  }
                />
              );
            })}
          </ul>
        </Panel>
      ))}
      <Panel title={t("onlineMachine.title")}>
        <OnlineMachineToggle enabled={atzar?.online_enabled ?? false} />
      </Panel>
      <Panel title={t("emailLogin.title")}>
        <EmailLoginToggle enabled={auth?.email_login_enabled ?? true} />
      </Panel>
    </>
  );
}
