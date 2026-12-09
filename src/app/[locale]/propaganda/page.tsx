import { redirect } from "@/i18n/navigation";

/** The programme now lives on the Party page, below the projects. */
export default async function PropagandaPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: "/projects#program", locale });
}
