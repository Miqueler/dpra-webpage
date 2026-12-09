import { getTranslations, setRequestLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { BulletinForm } from "@/components/bulletin/BulletinForm";
import { BulletinActions } from "@/components/bulletin/BulletinActions";
import type { Bulletin } from "@/types/database";

const ARCHIVE_LIMIT = 52;

function Body({ text }: { text: string }) {
  return (
    <div className="space-y-4 text-party-cream/90">
      {text.split(/\n\s*\n/).map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line">
          {paragraph}
        </p>
      ))}
    </div>
  );
}

function Byline({ text, edited }: { text: string; edited: string | null }) {
  return (
    <p className="mb-4 text-xs uppercase tracking-widest text-party-cream/50">
      {text}
      {edited && ` · ${edited}`}
    </p>
  );
}

export default async function BulletinPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const me = auth.user?.id ?? null;

  const [{ data: rows }, { data: profile }, { data: editor }] = await Promise.all([
    supabase
      .from("bulletins")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(ARCHIVE_LIMIT),
    me
      ? supabase.from("profiles").select("is_admin").eq("id", me).maybeSingle()
      : Promise.resolve({ data: null }),
    me
      ? supabase.from("bulletin_editors").select("user_id").eq("user_id", me).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const bulletins: Bulletin[] = rows ?? [];
  const isAdmin = Boolean(profile?.is_admin);
  const canPost = isAdmin || Boolean(editor);
  const canManage = (b: Bulletin) => isAdmin || (canPost && b.author_id === me);

  const t = await getTranslations("bulletin");

  const week = (value: string) =>
    new Date(`${value}T00:00:00Z`).toLocaleDateString(locale, {
      timeZone: "UTC",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  const moment = (value: string) => new Date(value).toLocaleString(locale);
  const byline = (bulletin: Bulletin) => (
    <Byline
      text={t("byline", {
        author: bulletin.author_username,
        date: moment(bulletin.created_at),
      })}
      edited={bulletin.updated_at !== bulletin.created_at ? t("edited") : null}
    />
  );

  const [latest, ...archive] = bulletins;

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-8 text-party-cream/70">{t("intro")}</p>

      {canPost && (
        <PosterCard className="mb-10">
          <h3 className="font-display mb-4 text-xl uppercase tracking-wide text-party-cream">
            {t("newIssue")}
          </h3>
          <BulletinForm />
        </PosterCard>
      )}

      {!latest ? (
        <PosterCard>
          <p className="text-party-cream/60">{t("empty")}</p>
        </PosterCard>
      ) : (
        <>
          <PosterCard className="mb-12">
            <p className="font-display mb-2 text-xs uppercase tracking-[0.3em] text-party-red">
              {t("weekOf", { date: week(latest.week_of) })}
            </p>
            <h3 className="font-display mb-2 text-2xl uppercase tracking-wide text-party-cream sm:text-3xl">
              {latest.title}
            </h3>
            {byline(latest)}
            <Body text={latest.body} />
            {canManage(latest) && <BulletinActions bulletin={latest} />}
          </PosterCard>

          {archive.length > 0 && (
            <>
              <h3 className="font-display mb-4 text-xl uppercase tracking-wide text-party-cream">
                {t("archive")}
              </h3>
              <ul className="border-b border-party-cream/10">
                {archive.map((bulletin) => (
                  <li key={bulletin.id} className="border-t border-party-cream/10">
                    <details className="group">
                      <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-4 gap-y-1 py-4 hover:bg-party-cream/5">
                        <span className="basis-40 text-xs uppercase tracking-widest text-party-red">
                          <span className="mr-2 inline-block text-party-cream/40 transition-transform group-open:rotate-90">
                            ▸
                          </span>
                          {week(bulletin.week_of)}
                        </span>
                        <span className="font-display min-w-0 flex-1 text-party-cream">
                          {bulletin.title}
                        </span>
                      </summary>
                      <div className="pb-6 pl-5">
                        {byline(bulletin)}
                        <Body text={bulletin.body} />
                        {canManage(bulletin) && <BulletinActions bulletin={bulletin} />}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
