// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Avatar } from "@/components/cosmetics/Avatar";
import { HatWardrobe } from "@/components/cosmetics/HatWardrobe";
import { LootboxOpener } from "@/components/cosmetics/LootboxOpener";
import { GiftLootboxForm } from "@/components/cosmetics/GiftLootboxForm";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeSupabase, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({
  useRouter: vi.fn(),
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

let supabase: FakeSupabase;
let router: FakeRouter;
const lootbox = (key: string) => text("en", `games.lootbox.${key}`);
const fill = (message: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((m, [k, v]) => m.replace(`{${k}}`, String(v)), message);

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
});

describe("Avatar", () => {
  it("puts the hat worn on the picture", () => {
    const { container } = renderWithIntl(
      <Avatar src="https://lh3.googleusercontent.com/me.png" username="ana" hat="ushanka" size={64} />,
    );
    expect(screen.getByAltText("ana")).toBeVisible();
    expect(container.querySelector('img[src*="/hats/ushanka.svg"]')).not.toBeNull();
  });

  it("shows the initial when there is no picture, and no hat when none is worn", () => {
    const { container } = renderWithIntl(<Avatar src={null} username="boris" size={32} />);
    expect(screen.getByRole("img", { name: "boris" })).toHaveTextContent("b");
    expect(container.querySelector('img[src*="/hats/"]')).toBeNull();
  });

  it("draws a helmet over the picture, which shows through its visor", () => {
    const { container } = renderWithIntl(
      <Avatar src="https://lh3.googleusercontent.com/me.png" username="ana" hat="astronaut-helmet" size={64} />,
    );
    const picture = screen.getByAltText("ana");
    const helmet = container.querySelector('img[src*="/hats/astronaut-helmet.svg"]')!;
    // Drawn after the picture, so on top of it; and wider than it, around it.
    expect(picture.compareDocumentPosition(helmet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(parseFloat((helmet as HTMLElement).style.width)).toBeGreaterThan(64);
    expect(parseFloat((picture.parentElement as HTMLElement).style.width)).toBeLessThan(64);
  });

  it("ignores a hat it does not know", () => {
    const { container } = renderWithIntl(<Avatar src={null} username="c" hat="nonsense" size={32} />);
    expect(container.querySelector('img[src*="/hats/"]')).toBeNull();
  });
});

describe("LootboxOpener", () => {
  const openButton = () => screen.getByRole("button", { name: fill(lootbox("open"), { price: 100 }) });

  it("opens a crate, shows the new hat and wears it on request", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [{ hat: "ushanka", rarity: "rare", duplicate: false, refund: 0 }],
      error: null,
    } as never);
    renderWithIntl(<LootboxOpener affordable suspense={false} />);
    await userEvent.click(openButton());

    const reveal = await screen.findByRole("status");
    expect(reveal).toHaveTextContent(text("en", "games.hats.names.ushanka"));
    expect(reveal).toHaveTextContent(text("en", "games.hats.rarities.rare"));
    expect(reveal).toHaveTextContent(lootbox("new"));
    expect(supabase.rpc).toHaveBeenCalledWith("open_lootbox");
    expect(router.refresh).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: lootbox("wear") }));
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("equip_hat", { hat_id: "ushanka" }));
    expect(await screen.findByText(lootbox("wearing"))).toBeVisible();
  });

  it("says what a duplicate paid, and offers no wearing it again", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [{ hat: "top-hat", rarity: "epic", duplicate: true, refund: 100 }],
      error: null,
    } as never);
    renderWithIntl(<LootboxOpener affordable suspense={false} />);
    await userEvent.click(openButton());
    expect(await screen.findByRole("status")).toHaveTextContent(fill(lootbox("duplicate"), { coins: 100 }));
    expect(screen.queryByRole("button", { name: lootbox("wear") })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: fill(lootbox("another"), { price: 100 }) })).toBeEnabled();
  });

  it("explains a crate it could not pay for", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "insufficient_coins" } } as never);
    renderWithIntl(<LootboxOpener affordable suspense={false} />);
    await userEvent.click(openButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(lootbox("errors.insufficient_coins"));
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("shakes the crate a moment before showing the hat", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [{ hat: "fedora", rarity: "common", duplicate: false, refund: 0 }],
      error: null,
    } as never);
    renderWithIntl(<LootboxOpener affordable />);
    await userEvent.click(openButton());

    expect(screen.getByRole("button", { name: lootbox("opening") })).toBeDisabled();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(await screen.findByRole("status", undefined, { timeout: 3000 })).toHaveTextContent(
      text("en", "games.hats.names.fedora"),
    );
  });

  it("cannot be pressed without the coins", () => {
    renderWithIntl(<LootboxOpener affordable={false} />);
    expect(openButton()).toBeDisabled();
  });
});

describe("HatWardrobe", () => {
  it("wears the hat chosen, or none", async () => {
    renderWithIntl(<HatWardrobe owned={["fedora", "ushanka"]} worn="fedora" />);
    const fedora = screen.getByRole("radio", { name: /Fedora/ });
    expect(fedora).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByRole("radio", { name: /Ushanka/ }));
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("equip_hat", { hat_id: "ushanka" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: /Ushanka/ })).toHaveAttribute("aria-checked", "true"));

    await userEvent.click(screen.getByRole("radio", { name: new RegExp(text("en", "auth.profile.hat.none")) }));
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("equip_hat", { hat_id: null }));
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it("points to the crates when there are no hats yet", () => {
    renderWithIntl(<HatWardrobe owned={[]} worn={null} />);
    expect(screen.getByRole("link", { name: text("en", "auth.profile.hat.toCrates") })).toHaveAttribute(
      "href",
      "/games/lootbox",
    );
  });
});

describe("CitizenStickers", () => {
  it("removes a sticker once the admin confirms, and refreshes the file", async () => {
    const { CitizenStickers } = await import("@/components/admin/CitizenStickers");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderWithIntl(<CitizenStickers userId="u1" stickers={["pi", "op-add"]} />);
    const name = text("en", "games.stickers.items.pi.name");
    await userEvent.click(
      screen.getByRole("button", { name: text("en", "admin.stickers.remove").replace("{name}", name) }),
    );
    await waitFor(() =>
      expect(supabase.rpc).toHaveBeenCalledWith("remove_sticker", { target_user: "u1", sticker_id: "pi" }),
    );
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("removes nothing if the admin thinks better of it", async () => {
    const { CitizenStickers } = await import("@/components/admin/CitizenStickers");
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderWithIntl(<CitizenStickers userId="u1" stickers={["pi"]} />);
    await userEvent.click(screen.getByRole("button"));
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("says when the album is empty", async () => {
    const { CitizenStickers } = await import("@/components/admin/CitizenStickers");
    renderWithIntl(<CitizenStickers userId="u1" stickers={[]} />);
    expect(screen.getByText(text("en", "admin.stickers.empty"))).toBeVisible();
  });
});

describe("gifted crates", () => {
  it("opens a gifted crate for free", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [{ hat: "fedora", rarity: "common", duplicate: false, refund: 0 }],
      error: null,
    } as never);
    renderWithIntl(<LootboxOpener affordable={false} gifts={2} suspense={false} />);
    await userEvent.click(screen.getByRole("button", { name: `${lootbox("openGift")} (2)` }));
    expect(await screen.findByRole("status")).toHaveTextContent(text("en", "games.hats.names.fedora"));
    expect(supabase.rpc).toHaveBeenCalledWith("open_gift_lootbox");
  });

  it("gifts a crate by username and shows the achievement it earned", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: ["good-friend"], error: null } as never);
    renderWithIntl(<GiftLootboxForm affordable friends={["ana"]} sent={0} />);
    await userEvent.type(screen.getByRole("combobox", { name: lootbox("giftTo") }), "ana");
    await userEvent.click(screen.getByRole("button", { name: fill(lootbox("giftSubmit"), { price: 100 }) }));

    expect(supabase.rpc).toHaveBeenCalledWith("gift_lootbox", { recipient_username: "ana" });
    expect(await screen.findByText(fill(lootbox("giftSent"), { name: "ana" }))).toBeVisible();
    expect(screen.getByText(text("en", "games.stickers.items.good-friend.name"))).toBeVisible();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("says why a gift was refused", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "gift_to_self" } } as never);
    renderWithIntl(<GiftLootboxForm affordable friends={[]} sent={3} />);
    await userEvent.type(screen.getByRole("combobox", { name: lootbox("giftTo") }), "me");
    await userEvent.click(screen.getByRole("button", { name: fill(lootbox("giftSubmit"), { price: 100 }) }));
    expect(await screen.findByRole("alert")).toHaveTextContent(lootbox("errors.gift_to_self"));
  });
});
