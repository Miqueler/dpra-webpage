import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { NEWS_KIND_STYLE } from "@/lib/news";
import type { NewsKind } from "@/types/database";

/** The small label that says what a post is. */
export function NewsKindLabel({ kind, className }: { kind: NewsKind; className?: string }) {
  const t = useTranslations("news.kinds");
  return (
    <span
      className={clsx(
        "inline-block border px-2 py-0.5 text-[10px] uppercase tracking-widest",
        NEWS_KIND_STYLE[kind],
        className,
      )}
    >
      {t(kind)}
    </span>
  );
}
