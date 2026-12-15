import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin";
import { DataTable, Field, Panel } from "@/components/admin/AdminParts";
import { GrantCoinsForm } from "@/components/admin/GrantCoinsForm";
import { RankForm } from "@/components/admin/RankForm";
import { BulletinEditorToggle } from "@/components/admin/BulletinEditorToggle";
import { CitizenGifts } from "@/components/admin/CitizenGifts";
import { CitizenStickers } from "@/components/admin/CitizenStickers";
import { CitizenRolls } from "@/components/admin/CitizenRolls";
import { RigRollForm } from "@/components/admin/RigRollForm";
import { DeleteCitizenButton } from "@/components/admin/DeleteCitizenButton";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEDGER_LIMIT = 20;

/** One citizen's file, and everything the Commissariat can do to them. */
export default async function AdminCitizenPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireAdmin(locale);

  const [
    { data: citizens },
    { data: editor },
    { data: hats },
    { data: stickers },
    { count: waiting },
    { data: ledger },
    { data: rigged },
  ] = await Promise.all([
    supabase.rpc("admin_citizens"),
    supabase.from("bulletin_editors").select("user_id").eq("user_id", id).maybeSingle(),
    supabase.from("citizen_hats").select("hat").eq("user_id", id),
    supabase.from("citizen_stickers").select("sticker").eq("user_id", id).order("acquired_at"),
    supabase
      .from("lootbox_gifts")
      .select("id", { count: "exact", head: true })
      .eq("recipient", id)
      .is("opened_at", null),
    supabase
      .from("coin_transactions")
      .select("*")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(LEDGER_LIMIT),
    supabase
      .from("rigged_rolls")
      .select("roll_number, message, used_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  const citizen = (citizens ?? []).find((c) => c.id === id);
  if (!citizen) notFound();

  const t = await getTranslations("admin");
  const tRanks = await getTranslations("common.ranks");
  const day = (value: string | null) => (value ? new Date(value).toLocaleDateString(locale) : t("never"));
  const moment = (value: string | null) => (value ? new Date(value).toLocaleString(locale) : t("never"));
  const usernames = new Map((citizens ?? []).map((c) => [c.id, c.username]));
  const album = (stickers ?? []).map((row) => row.sticker);

  return (
    <>
      <Link
        href="/admin/citizens"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {t("citizens.back")}
      </Link>

      <div className="mb-8 flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <h3 className="font-display text-3xl uppercase tracking-wide text-party-cream">{citizen.username}</h3>
        <span className="text-xs uppercase tracking-widest text-party-red">{tRanks(citizen.rank)}</span>
        {citizen.is_admin && (
          <span className="border border-party-red px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-party-red">
            {t("adminBadge")}
          </span>
        )}
        <span className="font-display ml-auto text-2xl text-atzar-gold">{citizen.coins}¤</span>
      </div>

      <Panel title={t("citizens.file")}>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label={t("fields.email")}>
            {citizen.email ?? "—"}
            {citizen.email && !citizen.email_confirmed && (
              <span className="ml-2 text-xs uppercase tracking-widest text-party-red">{t("unconfirmed")}</span>
            )}
          </Field>
          <Field label={t("fields.joined")}>{day(citizen.created_at)}</Field>
          <Field label={t("fields.lastSignIn")}>{moment(citizen.last_sign_in_at)}</Field>
          <Field label={t("fields.sponsor")}>{citizen.invited_by_username ?? "—"}</Field>
          <Field label={t("fields.recruits")}>{citizen.invited_count}</Field>
          <Field label={t("fields.friends")}>{citizen.friend_count}</Field>
          <Field label={t("fields.lastDailyBonus")}>{day(citizen.last_daily_bonus_at)}</Field>
          <Field label={t("fields.plays")}>{citizen.plays}</Field>
          <Field label={t("fields.bestScore")}>{citizen.best_score ?? "—"}</Field>
          <Field label={t("fields.lastPlayed")}>{moment(citizen.last_played_at)}</Field>
          <Field label={t("fields.hats")}>{(hats ?? []).length}</Field>
          <Field label={t("fields.achievements")}>{album.length}</Field>
        </dl>
      </Panel>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Panel title={t("actions.rank")}>
          <RankForm userId={citizen.id} currentRank={citizen.rank} />
        </Panel>
        <Panel title={t("actions.coins")}>
          <GrantCoinsForm userId={citizen.id} />
        </Panel>
      </div>

      <Panel title={t("actions.gifts")}>
        <CitizenGifts
          userId={citizen.id}
          hats={(hats ?? []).map((row) => row.hat)}
          stickers={album}
          waiting={waiting ?? 0}
        />
      </Panel>

      <Panel title={t("actions.bulletin")}>
        {citizen.is_admin ? (
          <p className="text-sm text-party-cream/50">{t("bulletinEditor.adminHint")}</p>
        ) : (
          <BulletinEditorToggle userId={citizen.id} enabled={!!editor} />
        )}
      </Panel>

      <Panel title={t("actions.stickers")}>
        <CitizenStickers userId={citizen.id} stickers={album} />
      </Panel>

      <Panel title={t("citizens.recentCoins")}>
        {(ledger ?? []).length === 0 ? (
          <p className="text-sm text-party-cream/50">{t("ledger.empty")}</p>
        ) : (
          <DataTable
            head={[t("ledger.when"), t("ledger.amount"), t("ledger.reason"), t("ledger.by"), t("ledger.note")]}
            align={["left", "right", "left", "left", "left"]}
            rows={(ledger ?? []).map((entry) => [
              <span key="when" className="whitespace-nowrap text-xs text-party-cream/60">
                {moment(entry.created_at)}
              </span>,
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

      <Panel title={t("actions.rolls")}>
        <CitizenRolls userId={citizen.id} />
      </Panel>

      <Panel title={t("actions.rig")}>
        <RigRollForm
          userId={citizen.id}
          waiting={(rigged ?? []).find((r) => r.used_at === null) ?? null}
          lastUsed={(rigged ?? []).find((r) => r.used_at !== null)?.used_at ?? null}
        />
      </Panel>

      <Panel title={t("actions.delete")} className="border-party-red/40">
        {citizen.is_admin ? (
          <p className="text-sm text-party-cream/50">{t("deleteForm.protected")}</p>
        ) : (
          <DeleteCitizenButton userId={citizen.id} username={citizen.username} />
        )}
      </Panel>
    </>
  );
}
