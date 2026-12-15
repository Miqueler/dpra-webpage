// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HatCrafter } from "@/components/cosmetics/HatCrafter";
import { HatListingButton } from "@/components/cosmetics/HatListingButton";
import { SellHatForm } from "@/components/cosmetics/SellHatForm";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeSupabase, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

let supabase: FakeSupabase;
let router: FakeRouter;
const say = (key: string) => text("en", `games.exchange.${key}`);
const hatName = (id: string) => text("en", `games.hats.names.${id}`);
/** A message with its {placeholders} filled in. */
const fill = (path: string, values: Record<string, string | number>) =>
  text("en", path).replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));
/** A hat in the bench's list: its name comes first. */
const hatButton = (id: string) => screen.getByRole("button", { name: new RegExp(`^${hatName(id)}`) });

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => vi.restoreAllMocks());

describe("HatCrafter", () => {
  const spares = [
    { hat: "billed-cap", rarity: "common" as const, spare: 2 },
    { hat: "winter-hat", rarity: "common" as const, spare: 1 },
    { hat: "ushanka", rarity: "rare" as const, spare: 1 },
  ];

  it("says so when there is nothing to craft with", () => {
    renderWithIntl(<HatCrafter spares={[]} />);
    expect(screen.getByText(say("craft.noSpares"))).toBeVisible();
  });

  it("crafts three spares of one rarity and shows what came out", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [{ crafted_hat: "fedora", crafted_rarity: "rare", upgraded: true }],
      error: null,
    } as never);
    renderWithIntl(<HatCrafter spares={spares} />);
    const craft = screen.getByRole("button", { name: say("craft.button") });
    expect(craft).toBeDisabled();

    const pick = (id: string) => userEvent.click(hatButton(id));
    await pick("billed-cap");
    await pick("billed-cap");
    // No third spare of the cap: its button is spent.
    expect(hatButton("billed-cap")).toBeDisabled();
    await pick("winter-hat");
    expect(craft).toBeEnabled();

    await userEvent.click(craft);
    expect(supabase.rpc).toHaveBeenCalledWith("craft_hats", { hat_ids: ["billed-cap", "billed-cap", "winter-hat"] });
    expect(await screen.findByRole("status")).toHaveTextContent(hatName("fedora"));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("starts over when a hat of another rarity is picked", async () => {
    renderWithIntl(<HatCrafter spares={spares} />);
    await userEvent.click(hatButton("billed-cap"));
    await userEvent.click(hatButton("ushanka"));
    expect(screen.getByRole("button", { name: fill("games.exchange.craft.remove", { name: hatName("ushanka") }) })).toBeVisible();
    expect(screen.queryByRole("button", { name: fill("games.exchange.craft.remove", { name: hatName("billed-cap") }) })).toBeNull();
  });
});

describe("SellHatForm", () => {
  it("lists a hat at a negative price after asking first", async () => {
    renderWithIntl(<SellHatForm owned={[{ hat: "fedora", copies: 1 }]} />);
    expect(screen.getByText(say("sell.lastCopy"))).toBeVisible();
    const price = screen.getByLabelText(say("sell.price"));
    await userEvent.clear(price);
    await userEvent.type(price, "-30");
    expect(screen.getByText(fill("games.exchange.sell.negative", { coins: 30 }))).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: say("sell.submit") }));
    expect(window.confirm).toHaveBeenCalled();
    expect(supabase.rpc).toHaveBeenCalledWith("list_hat", { hat_id: "fedora", asking: -30 });
    expect(await screen.findByRole("status")).toHaveTextContent(hatName("fedora"));
  });

  it("refuses prices out of range, and shows the server's refusal", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "too_many_listings" } } as never);
    renderWithIntl(<SellHatForm owned={[{ hat: "fedora", copies: 3 }]} />);
    const price = screen.getByLabelText(say("sell.price"));
    const submit = screen.getByRole("button", { name: say("sell.submit") });
    await userEvent.clear(price);
    await userEvent.type(price, "-5000");
    expect(submit).toBeDisabled();
    await userEvent.clear(price);
    await userEvent.type(price, "10");
    await userEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent(say("sell.errors.too_many_listings"));
  });
});

describe("HatListingButton", () => {
  it("buys a hat, or takes one that pays", async () => {
    renderWithIntl(<HatListingButton listing="l1" name="Fedora" price={-20} action="buy" />);
    await userEvent.click(screen.getByRole("button", { name: say("listing.take") }));
    expect(window.confirm).toHaveBeenCalledWith(fill("games.exchange.listing.confirmTake", { name: "Fedora", coins: 20 }));
    expect(supabase.rpc).toHaveBeenCalledWith("buy_hat", { listing_id: "l1" });
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it("withdraws a listing, and says when someone got there first", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "unknown_listing" } } as never);
    renderWithIntl(<HatListingButton listing="l1" name="Fedora" price={10} action="withdraw" />);
    await userEvent.click(screen.getByRole("button", { name: say("listing.withdraw") }));
    expect(supabase.rpc).toHaveBeenCalledWith("withdraw_hat_listing", { listing_id: "l1" });
    expect(await screen.findByRole("alert")).toHaveTextContent(say("listing.errors.unknown_listing"));
  });

  it("cannot buy what the citizen cannot afford", () => {
    renderWithIntl(<HatListingButton listing="l1" name="Fedora" price={500} action="buy" affordable={false} />);
    expect(screen.getByRole("button", { name: say("listing.buy") })).toBeDisabled();
  });
});
