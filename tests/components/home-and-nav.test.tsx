// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/[locale]/page";
import RecruitmentPage from "@/app/[locale]/recruitment/page";
import { Header } from "@/components/layout/Header";
import { excerpt } from "@/lib/bulletin";
import { createClient } from "@/lib/supabase/server";
import type { Bulletin, Profile, StickerSpot } from "@/types/database";
import { text } from "../helpers/messages";
import { fakeQuery, fakeSupabase, routeTables, type FakeSupabase } from "../helpers/supabase";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const { messages } = await import("../helpers/messages");
  return {
    setRequestLocale: vi.fn(),
    getTranslations: async (namespace?: string) =>
      createTranslator({ locale: "en", messages: messages.en, namespace } as never),
  };
});
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
// Client components the header renders; not under test here.
vi.mock("@/components/layout/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@/components/privacy/PrivacyConsent", () => ({ PrivacyConsent: () => null }));
vi.mock("@/components/layout/UserMenu", () => ({ UserMenu: () => null }));

let supabase: FakeSupabase;
const params = Promise.resolve({ locale: "en" });
const home = (key: string) => text("en", `home.${key}`);

const profile: Profile = {
  id: "u1",
  username: "great_abril",
  avatar_url: null,
  rank: "comrade",
  coins: 135,
  is_admin: false,
  machine_code: "ABC123",
  invited_by: null,
  last_daily_bonus_at: null,
  privacy_accepted_at: "2026-01-01T00:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
};

const bulletin: Bulletin = {
  id: "b1",
  week_of: "2026-12-07",
  title: "Harvest exceeds plan",
  body: "The wheat came in early.\n\nThe Party takes credit.",
  author_id: "u2",
  author_username: "editor",
  created_at: "2026-12-08T10:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
};

const spot = (n: number): StickerSpot => ({
  id: `s${n}`,
  user_id: "u1",
  author_username: "great_abril",
  photo_path: `u1/photo-${n}.webp`,
  latitude: 41.38,
  longitude: 2.11,
  accuracy_m: 10,
  sticker_count: n, like_count: 0,
  created_at: "2026-12-08T10:00:00Z",
});

function signIn(who: Profile | null) {
  supabase.auth.getUser.mockResolvedValue({
    data: { user: who ? { id: who.id } : null },
    error: null,
  } as never);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
  supabase = fakeSupabase();
  vi.mocked(createClient).mockResolvedValue(supabase as never);
});

function links() {
  return screen.getAllByRole("link").map((link) => link.getAttribute("href"));
}

describe("the home page for visitors", () => {
  it("invites them to enlist and shows the teasers", async () => {
    signIn(null);
    render(await HomePage({ params }));

    expect(screen.getByRole("link", { name: home("hero.ctaPrimary") })).toHaveAttribute(
      "href",
      "/recruitment",
    );
    expect(screen.getByRole("heading", { name: home("teasers.party.title") })).toBeVisible();
    expect(screen.getByRole("heading", { name: home("teasers.bulletin.title") })).toBeVisible();
    expect(supabase.from).not.toHaveBeenCalled();
  });
});

describe("the home page for citizens", () => {
  let spots: ReturnType<typeof fakeQuery>;

  beforeEach(() => {
    signIn(profile);
    spots = fakeQuery({ data: [spot(3), spot(2), spot(1)] });
    routeTables(supabase, {
      profiles: fakeQuery({ data: profile }),
      bulletins: fakeQuery({ data: [bulletin] }),
      sticker_spots: spots,
    });
  });

  it("greets them and offers no enlist button", async () => {
    render(await HomePage({ params }));

    expect(
      screen.getByRole("heading", { name: `Welcome back, ${profile.username}` }),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: home("hero.ctaPrimary") })).toBeNull();
    expect(links()).not.toContain("/recruitment");
  });

  it("shows the latest bulletin", async () => {
    render(await HomePage({ params }));

    expect(screen.getByRole("heading", { name: bulletin.title })).toBeVisible();
    expect(screen.getByText("The wheat came in early. The Party takes credit.")).toBeVisible();
    expect(screen.getByText("By editor")).toBeVisible();
  });

  it("shows the three most recent sticker photos, however old", async () => {
    render(await HomePage({ params }));

    const photos = screen.getAllByRole("img", { name: /A sticker spot reported by/ });
    expect(photos.map((img) => img.getAttribute("src"))).toEqual([
      "https://abc.supabase.co/storage/v1/object/public/sticker-photos/u1/photo-3.webp",
      "https://abc.supabase.co/storage/v1/object/public/sticker-photos/u1/photo-2.webp",
      "https://abc.supabase.co/storage/v1/object/public/sticker-photos/u1/photo-1.webp",
    ]);
    expect(spots.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(spots.limit).toHaveBeenCalledWith(3);
    // Newest first, with no cut-off by date.
    expect(spots.eq).not.toHaveBeenCalled();
  });

  it("leads to every section, and to the Commissariat only for admins", async () => {
    render(await HomePage({ params }));
    for (const href of ["/projects", "/bulletin", "/stickers", "/games", "/profile"]) {
      expect(links()).toContain(href);
    }
    expect(links()).not.toContain("/admin");
  });

  it("leads admins to the Commissariat too", async () => {
    routeTables(supabase, {
      profiles: fakeQuery({ data: { ...profile, is_admin: true } }),
      bulletins: fakeQuery({ data: [] }),
      sticker_spots: fakeQuery({ data: [] }),
    });
    render(await HomePage({ params }));

    expect(links()).toContain("/admin");
    expect(screen.getByText(home("citizen.bulletin.empty"))).toBeVisible();
    expect(screen.getByText(home("citizen.stickers.empty"))).toBeVisible();
  });
});

describe("the top bar", () => {
  it("has no Home, Propaganda or Enlistment entries", async () => {
    signIn(null);
    render(await Header());
    const nav = screen.getAllByRole("navigation")[0];
    const hrefs = within(nav)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));

    expect(hrefs).toEqual(["/projects", "/bulletin", "/stickers", "/games"]);
    // The logo still leads home.
    expect(screen.getByRole("link", { name: /DPRA/ })).toHaveAttribute("href", "/");
  });
});

describe("the enlistment page", () => {
  it("offers visitors the enlist button", async () => {
    signIn(null);
    render(await RecruitmentPage({ params }));
    expect(
      screen.getByRole("link", { name: text("en", "recruitment.cta.button") }),
    ).toBeVisible();
  });

  it("tells citizens they are already enlisted instead", async () => {
    signIn(profile);
    render(await RecruitmentPage({ params }));
    expect(screen.queryByRole("link", { name: text("en", "recruitment.cta.button") })).toBeNull();
    expect(screen.getByText(text("en", "recruitment.cta.enlisted"))).toBeVisible();
  });
});

describe("excerpt", () => {
  it("keeps a short bulletin whole, on one line", () => {
    expect(excerpt("One.\n\nTwo.")).toBe("One. Two.");
  });

  it("cuts a long one at a word", () => {
    const cut = excerpt("word ".repeat(100), 22);
    expect(cut).toBe("word word word word…");
  });
});
