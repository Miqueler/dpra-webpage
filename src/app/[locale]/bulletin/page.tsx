import { redirect } from "@/i18n/navigation";

/** The weekly bulletin now lives in News; old links still arrive. */
export default async function BulletinPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: "/news?kind=bulletin", locale });
}
