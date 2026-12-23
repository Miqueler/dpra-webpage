import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { PosterCard } from "@/components/ui/PosterCard";
import { NewsActions } from "@/components/news/NewsActions";
import { NewsKindLabel } from "@/components/news/NewsKindLabel";
import { NewsBody, useNewsDate } from "@/components/news/NewsParts";
import type { Bulletin } from "@/types/database";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One post in News, whole, with its own address to share. */
export default async function NewsPostPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: post }, { data: auth }] = await Promise.all([
    supabase.from("bulletins").select("*").eq("id", id).maybeSingle(),
    getAuthUser(),
  ]);
  if (!post) notFound();

  const me = auth.user?.id ?? null;
  const [{ data: profile }, { data: editor }] = me
    ? await Promise.all([
        supabase.from("profiles").select("is_admin").eq("id", me).maybeSingle(),
        supabase.from("bulletin_editors").select("user_id").eq("user_id", me).maybeSingle(),
      ])
    : [{ data: null }, { data: null }];
  const isAdmin = Boolean(profile?.is_admin);
  const canManage = isAdmin || (Boolean(editor) && post.author_id === me);

  const t = await getTranslations("news");

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
      <Link
        href="/news"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {t("back")}
      </Link>
      <PosterCard>
        <Post post={post} byline={t("byline", { author: post.author_username, date: new Date(post.created_at).toLocaleString(locale) })} edited={post.updated_at !== post.created_at ? t("edited") : null} />
        {canManage && <NewsActions bulletin={post} afterDelete="/news" />}
      </PosterCard>
    </div>
  );
}

function Post({ post, byline, edited }: { post: Bulletin; byline: string; edited: string | null }) {
  const date = useNewsDate();
  return (
    <article>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <NewsKindLabel kind={post.kind} />
        <span className="font-display text-xs uppercase tracking-[0.3em] text-party-red">{date(post)}</span>
      </div>
      <h2 className="font-display mb-2 text-3xl uppercase tracking-wide text-party-cream sm:text-4xl">{post.title}</h2>
      <p className="mb-6 text-xs uppercase tracking-widest text-party-cream/50">
        {byline}
        {edited && ` · ${edited}`}
      </p>
      <NewsBody text={post.body} />
    </article>
  );
}
