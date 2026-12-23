import { getTranslations } from "next-intl/server";
import { WatchingEye } from "@/components/ui/WatchingEye";

/**
 * Shown the instant a navigation starts, while the real page streams in —
 * without it, the previous page just sits there frozen until the new one's
 * data finishes loading server-side, which can take a couple of seconds.
 */
export default async function Loading() {
  const t = await getTranslations("common");
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 py-20">
      <WatchingEye className="h-10 w-16" />
      <p className="font-display text-xs uppercase tracking-[0.3em] text-party-cream/50">
        {t("common.loading")}
      </p>
    </div>
  );
}
