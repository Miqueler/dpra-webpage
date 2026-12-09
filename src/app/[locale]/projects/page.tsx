import { getTranslations, setRequestLocale } from "next-intl/server";
import { PosterCard, SectionHeading } from "@/components/ui/PosterCard";
import { LinkButton } from "@/components/ui/LinkButton";

type Plank = {
  title: string;
  body: string;
};

/** The Party: its current projects, then its doctrine and programme. */
export default async function ProjectsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("projects");
  const tp = await getTranslations("propaganda");
  const paragraphs = tp.raw("praise.paragraphs") as string[];
  const planks = tp.raw("program.planks") as Plank[];

  const projects = [
    { key: "stickers" as const, href: "/stickers" },
    { key: "expansion" as const },
    { key: "atzar" as const, href: "/atzar" },
    { key: "ministry" as const, href: "/projects#program" },
    { key: "opposition" as const },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("page.eyebrow")} title={t("page.title")} />

      <div className="mb-20 grid gap-6 sm:grid-cols-2">
        {projects.map(({ key, href }) => (
          <PosterCard key={key} className="flex flex-col">
            <p className="font-display mb-3 inline-block self-start border border-party-red px-2 py-1 text-[11px] uppercase tracking-[0.2em] text-party-red">
              {t(`items.${key}.status`)}
            </p>
            <h3 className="font-display mb-3 text-xl uppercase tracking-wide text-party-cream">
              {t(`items.${key}.title`)}
            </h3>
            <p className="mb-6 flex-1 text-sm leading-relaxed text-party-cream/70">
              {t(`items.${key}.body`)}
            </p>
            {href && (
              <LinkButton href={href} locale={locale} variant="primary" className="self-start">
                {t(`items.${key}.cta`)}
              </LinkButton>
            )}
          </PosterCard>
        ))}
      </div>

      <div className="mx-auto max-w-3xl">
        <section id="doctrine" className="mb-20 scroll-mt-8">
          <SectionHeading eyebrow={tp("praise.eyebrow")} title={tp("praise.title")} />
          <PosterCard className="space-y-4 text-party-cream/90">
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </PosterCard>
        </section>

        <section id="program" className="scroll-mt-8">
          <SectionHeading eyebrow={tp("program.eyebrow")} title={tp("program.title")} />
          <p className="mb-8 text-party-cream/70">{tp("program.intro")}</p>

          <div className="space-y-6">
            {planks.map((plank, index) => (
              <PosterCard key={index}>
                <p className="font-display mb-2 text-xs uppercase tracking-[0.3em] text-party-red">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="font-display mb-2 text-xl uppercase tracking-wide text-party-cream">
                  {plank.title}
                </h3>
                <p className="text-party-cream/80">{plank.body}</p>
              </PosterCard>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
