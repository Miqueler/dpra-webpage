import type { NewsKind } from "@/types/database";

/** The kinds of post in News, in the order the filters and the form list them. */
export const NEWS_KINDS = ["bulletin", "update", "announcement"] as const satisfies readonly NewsKind[];

export function isNewsKind(value: unknown): value is NewsKind {
  return (NEWS_KINDS as readonly unknown[]).includes(value);
}

/** The colour of each kind's label. */
export const NEWS_KIND_STYLE: Record<NewsKind, string> = {
  bulletin: "border-party-red text-party-red",
  update: "border-atzar-gold text-atzar-gold",
  announcement: "border-party-cream/60 text-party-cream",
};

/** Characters of a post shown before "read more". */
export const EXCERPT_LENGTH = 320;

/** A post's opening, on one line, cut at a word near `max` characters. */
export function excerpt(body: string, max = EXCERPT_LENGTH) {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  const kept = space > max * 0.6 ? cut.slice(0, space) : cut;
  return `${kept.replace(/[\s.,;:!?—-]+$/, "")}…`;
}
