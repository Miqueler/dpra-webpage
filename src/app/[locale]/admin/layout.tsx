import type { ReactNode } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin";
import { SectionHeading } from "@/components/ui/PosterCard";
import { AdminNav } from "@/components/admin/AdminNav";

/** The admin console: a heading and its tabs, above whichever page is open. */
export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase } = await requireAdmin(locale);

  const [t, { count: badges }, { count: general }] = await Promise.all([
    getTranslations("admin"),
    supabase.from("badge_proposals").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("proposals").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const count = (badges ?? 0) + (general ?? 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8">
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} className="mb-6" />
      <AdminNav pending={count} />
      {children}
    </div>
  );
}
