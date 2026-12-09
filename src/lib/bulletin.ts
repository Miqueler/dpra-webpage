/** Characters of a bulletin shown before "read more". */
export const EXCERPT_LENGTH = 320;

/** A bulletin's opening, on one line, cut at a word near `max` characters. */
export function excerpt(body: string, max = EXCERPT_LENGTH) {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  const kept = space > max * 0.6 ? cut.slice(0, space) : cut;
  return `${kept.replace(/[\s.,;:!?—-]+$/, "")}…`;
}
