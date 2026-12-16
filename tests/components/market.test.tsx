// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TradeForm } from "@/components/market/TradeForm";
import { ApiKeys, MAX_KEYS, type ApiKeyRow } from "@/components/market/ApiKeys";
import { MarketBoard } from "@/components/market/MarketBoard";
import { MarketNewsList } from "@/components/market/MarketParts";
import { PriceChart } from "@/components/market/PriceChart";
import { MarketLeaderboard, Portfolio } from "@/components/market/Portfolio";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { buyQuote, sellQuote } from "@/lib/market/quote";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeQuery, fakeSupabase, routeTables, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({
  useRouter: vi.fn(),
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

let supabase: FakeSupabase;
let router: FakeRouter;

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("TradeForm", () => {
  const form = (props: Partial<Parameters<typeof TradeForm>[0]> = {}) =>
    renderWithIntl(
      <TradeForm symbol="LOTT" company="Prole Lottery" price={12} liquidity={1000} coins={500} held={3} {...props} />,
    );
  const shares = () => screen.getByLabelText(text("en", "market.trade.shares"));

  it("quotes a purchase, buys, and refreshes the balance", async () => {
    supabase.rpc.mockResolvedValue({ data: [{ bought: 10, paid: 122, price: 12.1 }], error: null });
    form();
    await userEvent.clear(shares());
    await userEvent.type(shares(), "10");
    const quote = buyQuote(12, 1000, 10)!;
    expect(screen.getByText(new RegExp(`About ${quote.coins}¤ for 10 shares`))).toBeVisible();

    const submit = screen.getAllByRole("button", { name: text("en", "market.trade.buy") }).at(-1)!;
    await userEvent.click(submit);

    expect(await screen.findByRole("status")).toHaveTextContent("Bought 10 shares for 122¤.");
    expect(supabase.rpc).toHaveBeenCalledWith("market_buy", { company: "LOTT", shares: 10 });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("will not sell more than the citizen owns", async () => {
    form();
    await userEvent.click(screen.getByRole("button", { name: text("en", "market.trade.sell") }));
    await userEvent.clear(shares());
    await userEvent.type(shares(), "4");
    expect(screen.getByText(text("en", "market.trade.errors.not_enough_shares"))).toBeVisible();
    const submit = screen.getAllByRole("button", { name: text("en", "market.trade.sell") }).at(-1)!;
    expect(submit).toBeDisabled();
  });

  it("fills in the most the balance can buy", async () => {
    form({ coins: 0 });
    expect(screen.getByRole("button", { name: /Max \(0\)/ })).toBeDisabled();
  });

  it("says why the exchange refused an order", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: "feature_disabled" } });
    form();
    const submit = screen.getAllByRole("button", { name: text("en", "market.trade.buy") }).at(-1)!;
    await userEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent(text("en", "market.trade.errors.feature_disabled"));
    expect(router.refresh).not.toHaveBeenCalled();
  });
});

describe("MarketBoard", () => {
  it("refreshes the prices and the news at the press of a button", async () => {
    const news = fakeQuery({
      data: [{ id: 9, kind: "flash_crash", symbol: null, shock: "-6", published_at: "2026-12-12T09:00:00Z" }],
    });
    routeTables(supabase, { market_news: news });
    renderWithIntl(<MarketBoard initialQuotes={[]} initialNews={[]} references={{}} updatedAt="2026-12-12T08:00:00Z" />);
    expect(screen.queryByText(/Flash crash/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: text("en", "market.refresh") }));
    expect(supabase.rpc).toHaveBeenCalledWith("market_advance");
    expect(supabase.rpc).toHaveBeenCalledWith("market_overview");
    expect(await screen.findByText(/Flash crash/)).toBeVisible();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: text("en", "market.refresh") })).toBeEnabled();
  });
});

describe("MarketNewsList", () => {
  it("names the company in the headline and links the real case", () => {
    renderWithIntl(
      <MarketNewsList
        items={[
          { id: 1, kind: "division_bug", symbol: "TLSC", shock: "-4.2", published_at: "2026-12-12T10:00:00Z" },
          { id: 2, kind: "flash_crash", symbol: null, shock: "-6", published_at: "2026-12-12T09:00:00Z" },
          { id: 3, kind: "no_such_event", symbol: "TLSC", shock: "1", published_at: "2026-12-12T08:00:00Z" },
        ]}
        references={{ division_bug: "https://en.wikipedia.org/wiki/Pentium_FDIV_bug" }}
        emptyText="Nothing"
      />,
    );
    expect(screen.getByText(/Telescreen Industries's processors divide wrongly/)).toBeVisible();
    expect(screen.getByText(/Flash crash/)).toBeVisible();
    expect(screen.getByRole("link", { name: /source/ })).toHaveAttribute(
      "href",
      "https://en.wikipedia.org/wiki/Pentium_FDIV_bug",
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Down 4.2%")).toBeInTheDocument();
  });
});

describe("PriceChart", () => {
  const points = [
    { at: "2026-12-12T10:00:00Z", price: 10 },
    { at: "2026-12-12T10:01:00Z", price: 12.5 },
    { at: "2026-12-12T10:02:00Z", price: 11 },
  ];

  it("describes the line, and shows the same prices as a table", async () => {
    const onRange = vi.fn();
    renderWithIntl(<PriceChart company="Victory Gin" points={points} range={24} onRange={onRange} />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/From 10\.00¤ to 11\.00¤, low 10\.00¤, high 12\.50¤/);

    await userEvent.click(screen.getByRole("button", { name: text("en", "market.chart.ranges.168") }));
    expect(onRange).toHaveBeenCalledWith(168);

    await userEvent.click(screen.getByRole("button", { name: text("en", "market.chart.showTable") }));
    expect(screen.getAllByRole("row")).toHaveLength(4);
  });

  it("follows the arrow keys with a tooltip", async () => {
    renderWithIntl(<PriceChart company="Victory Gin" points={points} range={24} onRange={() => {}} />);
    screen.getByRole("img").focus();
    await userEvent.keyboard("{ArrowLeft}");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("12.50¤"));
  });
});

describe("Portfolio", () => {
  it("values shares at what selling them would bring in", () => {
    renderWithIntl(<Portfolio lines={[{ symbol: "LOTT", shares: 100, cost: 1300, price: 12, liquidity: 1000 }]} />);
    // 100 shares at 12¤ would be 1,200¤, but selling them pushes the price down.
    const worth = sellQuote(12, 1000, 100)!.coins;
    expect(worth).toBeLessThan(1200);
    expect(screen.getAllByText(`${worth.toLocaleString("en")}¤`)).toHaveLength(2);
    expect(screen.getAllByText(`−${1300 - worth}¤`)).toHaveLength(2);
  });
});

describe("MarketLeaderboard", () => {
  it("shows each trader's picture and hat, or their initial", () => {
    const { container } = renderWithIntl(
      <MarketLeaderboard
        rows={[
          { user_id: "a", username: "winston", avatar_url: "https://example.com/w.png", profit: 120, holdings: 0, trades: 4 },
          { user_id: "b", username: "julia", avatar_url: null, profit: -30, holdings: 50, trades: 2 },
        ]}
        hats={new Map([["a", "ushanka"]])}
      />,
    );
    expect(screen.getByRole("img", { name: "winston" })).toHaveAttribute("src", "https://example.com/w.png");
    expect(screen.getByRole("img", { name: "julia" })).toHaveTextContent("j");
    expect(container.querySelector('[data-hat="ushanka"]')).not.toBeNull();
    expect(screen.getByText("−30¤")).toBeVisible();
  });
});

describe("ApiKeys", () => {
  const k = (key: string) => text("en", `market.bots.keys.${key}`);
  const TOKEN = `dpra_${"c4".repeat(32)}`;
  const KEY: ApiKeyRow = {
    id: "k1",
    name: "Old bot",
    prefix: "dpra_c4c4c4",
    can_trade: false,
    created_at: "2026-12-01T10:00:00Z",
    last_used_at: null,
  };

  it("makes a trading key and shows it once", async () => {
    supabase.rpc.mockResolvedValue({ data: [{ id: "k2", token: TOKEN }], error: null });
    renderWithIntl(<ApiKeys keys={[KEY]} />);
    expect(screen.getByText("Old bot")).toBeVisible();
    expect(screen.getByText(`· ${k("readOnly")}`)).toBeVisible();

    await userEvent.type(screen.getByLabelText(k("name")), " Trader ");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: k("create") }));

    expect(supabase.rpc).toHaveBeenCalledWith("create_api_key", { key_name: "Trader", trading: true });
    expect(await screen.findByText(TOKEN)).toBeVisible();
    expect(screen.getByText(k("onlyOnce"))).toBeVisible();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("deletes a key once confirmed", async () => {
    renderWithIntl(<ApiKeys keys={[KEY]} />);
    await userEvent.click(screen.getByRole("button", { name: k("delete") }));
    expect(window.confirm).toHaveBeenCalled();
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("delete_api_key", { key_id: "k1" }));
  });

  it("makes no more than the most keys allowed", () => {
    renderWithIntl(<ApiKeys keys={Array.from({ length: MAX_KEYS }, (_, i) => ({ ...KEY, id: `k${i}` }))} />);
    expect(screen.getByRole("button", { name: k("create") })).toBeDisabled();
    expect(screen.getByText(text("en", "market.bots.keys.full").replace("{max}", String(MAX_KEYS)))).toBeVisible();
  });

  it("says why a key was not made", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: "too_many_keys" } });
    renderWithIntl(<ApiKeys keys={[]} />);
    await userEvent.type(screen.getByLabelText(k("name")), "Bot");
    await userEvent.click(screen.getByRole("button", { name: k("create") }));
    expect(await screen.findByRole("alert")).toHaveTextContent(k("errors.too_many_keys"));
  });
});
