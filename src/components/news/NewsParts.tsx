import { clsx } from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { excerpt } from "@/lib/news";
import type { Bulletin } from "@/types/database";
import { NewsKindLabel } from "./NewsKindLabel";

/** A post's text, a paragraph per blank line. */
export function NewsBody({ text }: { text: string }) {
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

/** "Week of 8 December 2026" for a bulletin, the day it was posted for anything else. */
export function useNewsDate() {
  const locale = useLocale();
  const t = useTranslations("news");
  return (post: Pick<Bulletin, "kind" | "week_of" | "created_at">, month: "long" | "short" = "long") =>
    post.kind === "bulletin"
      ? t("weekOf", {
          date: new Date(`${post.week_of}T00:00:00Z`).toLocaleDateString(locale, {
            timeZone: "UTC",
            day: "numeric",
            month,
            year: "numeric",
          }),
        })
      : new Date(post.created_at).toLocaleDateString(locale, { day: "numeric", month, year: "numeric" });
}

/** A post in a list: what it is, when, its headline and opening, and a link to the whole of it. */
export function NewsCard({ post, className, long }: { post: Bulletin; className?: string; long?: boolean }) {
  const t = useTranslations("news");
  const date = useNewsDate();
  return (
    <article
      className={clsx(
        "propaganda-grain relative flex h-full flex-col gap-3 border border-party-cream/20 bg-party-black-soft p-5 sm:p-6",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <NewsKindLabel kind={post.kind} />
        <span className="text-xs uppercase tracking-widest text-party-cream/50">{date(post)}</span>
      </div>
      <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">
        <Link href={`/news/${post.id}`} className="hover:text-party-red">
          {post.title}
        </Link>
      </h3>
      <p className="flex-1 text-sm text-party-cream/75">{excerpt(post.body, long ? undefined : 180)}</p>
      <p className="flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-widest">
        <span className="text-party-cream/40">{post.author_username}</span>
        <Link href={`/news/${post.id}`} className="font-display text-party-red hover:text-party-cream">
          {t("readMore")} →
        </Link>
      </p>
    </article>
  );
}
