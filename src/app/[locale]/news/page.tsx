import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { NEWS_KINDS, isNewsKind } from "@/lib/news";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { NewsForm } from "@/components/news/NewsForm";
import { NewsCard } from "@/components/news/NewsParts";
import type { Bulletin } from "@/types/database";

const LIMIT = 60;

export default async function NewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ kind?: string | string[] }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const asked = (await searchParams).kind;
  const kind = isNewsKind(asked) ? asked : null;

  const supabase = await createClient();
  const { data: auth } = await getAuthUser();
  const me = auth.user?.id ?? null;

  let query = supabase.from("bulletins").select("*").order("created_at", { ascending: false }).limit(LIMIT);
  if (kind) query = query.eq("kind", kind);

  const [{ data: rows }, { data: profile }, { data: editor }] = await Promise.all([
    query,
    me ? supabase.from("profiles").select("is_admin").eq("id", me).maybeSingle() : Promise.resolve({ data: null }),
    me
      ? supabase.from("bulletin_editors").select("user_id").eq("user_id", me).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const posts: Bulletin[] = rows ?? [];
  const canPost = Boolean(profile?.is_admin) || Boolean(editor);

  const t = await getTranslations("news");

  // With nothing filtered, the latest bulletin leads and the rest follow.
  const featured = kind ? null : (posts.find((post) => post.kind === "bulletin") ?? null);
  const rest = posts.filter((post) => post !== featured);

  const chip = (active: boolean) =>
    clsx(
      "font-display border px-3 py-1.5 text-xs uppercase tracking-widest",
      active
        ? "border-party-red bg-party-red text-party-cream"
        : "border-party-cream/20 text-party-cream/60 hover:border-party-cream/50 hover:text-party-cream",
    );

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-8 max-w-3xl text-party-cream/70">{t("intro")}</p>

      {canPost && (
        <PosterCard className="mb-10">
          <h3 className="font-display mb-4 text-xl uppercase tracking-wide text-party-cream">{t("newPost")}</h3>
          <NewsForm />
        </PosterCard>
      )}

      <nav aria-label={t("filters.label")} className="mb-8 flex flex-wrap gap-2">
        <Link href="/news" className={chip(kind === null)} aria-current={kind === null ? "true" : undefined}>
          {t("filters.all")}
        </Link>
        {NEWS_KINDS.map((k) => (
          <Link
            key={k}
            href={`/news?kind=${k}`}
            className={chip(kind === k)}
            aria-current={kind === k ? "true" : undefined}
          >
            {t(`kinds.${k}`)}
          </Link>
        ))}
      </nav>

      {posts.length === 0 ? (
        <PosterCard>
          <p className="text-party-cream/60">{kind ? t("emptyKind") : t("empty")}</p>
        </PosterCard>
      ) : (
        <>
          {featured && (
            <section className="mb-12">
              <h3 className="font-display mb-4 text-xs uppercase tracking-[0.3em] text-party-red">
                {t("latestBulletin")}
              </h3>
              <NewsCard post={featured} long className="border-party-red/50" />
            </section>
          )}
          {rest.length > 0 && (
            <section>
              {featured && (
                <h3 className="font-display mb-4 text-xl uppercase tracking-wide text-party-cream">{t("more")}</h3>
              )}
              <ul className="grid gap-6 sm:grid-cols-2">
                {rest.map((post) => (
                  <li key={post.id}>
                    <NewsCard post={post} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
