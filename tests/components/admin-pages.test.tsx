// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminNav } from "@/components/admin/AdminNav";
import { BulkGiftForm, parseUsernames } from "@/components/admin/BulkGiftForm";
import { CitizenRegister, type RegisterRow } from "@/components/admin/CitizenRegister";
import { DailyBars } from "@/components/admin/DailyBars";
import { FeatureSwitch } from "@/components/admin/FeatureSwitch";
import { usePathname, useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeSupabase, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({
  useRouter: vi.fn(),
  usePathname: vi.fn(),
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

let supabase: FakeSupabase;
let router: FakeRouter;

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
  vi.mocked(usePathname).mockReturnValue("/admin");
});

const admin = (key: string) => text("en", `admin.${key}`);

describe("AdminNav", () => {
  it("marks the open section and counts the proposals waiting", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/citizens/abc");
    renderWithIntl(<AdminNav pending={3} />);
    expect(screen.getByRole("link", { name: admin("nav.citizens") })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: admin("nav.overview") })).not.toHaveAttribute("aria-current");
    expect(screen.getByText("3")).toBeVisible();
  });

  it("shows no count when nothing waits", () => {
    renderWithIntl(<AdminNav pending={0} />);
    expect(screen.getByRole("link", { name: admin("nav.overview") })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: admin("nav.proposals") }).textContent).toBe(admin("nav.proposals"));
  });
});

describe("CitizenRegister", () => {
  const row = (username: string, coins: number, extra: Partial<RegisterRow> = {}): RegisterRow => ({
    id: username,
    username,
    email: `${username}@upc.edu`,
    rank: "Citizen",
    coins,
    plays: 0,
    isAdmin: false,
    isEditor: false,
    createdAt: "2026-01-01T00:00:00Z",
    lastSignInAt: null,
    ...extra,
  });
  const rows = [row("winston", 10), row("julia", 300), row("obrien", 50, { isAdmin: true })];
  const names = () => screen.getAllByRole("link").map((link) => link.textContent?.match(/^[a-z]+/)?.[0]);

  it("lists everyone by username, each linking to their file", () => {
    renderWithIntl(<CitizenRegister rows={rows} locale="en" />);
    expect(names()).toEqual(["julia", "obrien", "winston"]);
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("href", "/admin/citizens/julia");
  });

  it("searches by username or email and sorts by coins", async () => {
    renderWithIntl(<CitizenRegister rows={rows} locale="en" />);
    await userEvent.selectOptions(screen.getByRole("combobox"), "coins");
    expect(names()).toEqual(["julia", "obrien", "winston"]);
    await userEvent.type(screen.getByRole("searchbox"), "WIN");
    expect(names()).toEqual(["winston"]);
    expect(screen.getByText("1 of 3")).toBeVisible();
  });
});

describe("parseUsernames", () => {
  it("takes names by line, comma or space, once each, without @", () => {
    expect(parseUsernames("julia, @winston\nobrien  julia\n\n")).toEqual(["julia", "winston", "obrien"]);
  });
});

describe("BulkGiftForm", () => {
  const review = () => screen.getByRole("button", { name: admin("bulk.review") });

  it("counts the citizens first and gives nothing until confirmed", async () => {
    supabase.rpc.mockResolvedValue({ data: 12, error: null });
    renderWithIntl(<BulkGiftForm usernames={["julia"]} />);
    await userEvent.type(screen.getByLabelText(admin("bulk.coins")), "25");
    await userEvent.type(screen.getByLabelText(admin("bulk.note")), "Congress");
    await userEvent.click(review());

    expect(supabase.rpc).toHaveBeenCalledWith("admin_bulk_gift", {
      audience: "everyone",
      coins: 25,
      crates: 0,
      rolls: 0,
      active_days: 7,
      usernames: null,
      gift_note: "Congress",
      dry_run: true,
    });
    expect(await screen.findByText(/12 citizens will get 25¤, 0 crates and 0 rolls each/)).toBeVisible();
    expect(router.refresh).not.toHaveBeenCalled();

    await userEvent.click(await screen.findByRole("button", { name: admin("bulk.confirm") }));
    expect(supabase.rpc).toHaveBeenLastCalledWith("admin_bulk_gift", expect.objectContaining({ dry_run: false }));
    expect(await screen.findByText("Given to 12 citizens.")).toBeVisible();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("sends the names on the list and warns about unknown ones", async () => {
    supabase.rpc.mockResolvedValue({ data: 1, error: null });
    renderWithIntl(<BulkGiftForm usernames={["julia"]} />);
    await userEvent.click(screen.getByLabelText(admin("bulk.audiences.list")));
    await userEvent.type(screen.getByLabelText(admin("bulk.usernames")), "julia, ghost");
    expect(screen.getByText(/Not in the register: ghost/)).toBeVisible();
    await userEvent.type(screen.getByLabelText(admin("bulk.crates")), "2");
    await userEvent.click(review());
    expect(supabase.rpc).toHaveBeenCalledWith(
      "admin_bulk_gift",
      expect.objectContaining({ audience: "list", usernames: ["julia", "ghost"], crates: 2 }),
    );
  });

  it("refuses an empty gift without asking the database", async () => {
    renderWithIntl(<BulkGiftForm usernames={[]} />);
    await userEvent.click(review());
    expect(screen.getByText(admin("bulk.errors.empty_gift"))).toBeVisible();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("says so when nobody matches, and translates the database's refusals", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: 0, error: null });
    renderWithIntl(<BulkGiftForm usernames={[]} />);
    await userEvent.type(screen.getByLabelText(admin("bulk.coins")), "5");
    await userEvent.click(review());
    expect(await screen.findByText(admin("bulk.nobody"))).toBeVisible();

    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "invalid_coins" } });
    await userEvent.click(review());
    expect(await screen.findByText(admin("bulk.errors.invalid_coins"))).toBeVisible();
  });
});

describe("FeatureSwitch", () => {
  it("closes an open feature and refreshes", async () => {
    renderWithIntl(<ul><FeatureSwitch feature="shop" name="Achievement shop" enabled /></ul>);
    expect(screen.getByText(admin("switches.open"))).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: `${admin("switches.close")}: Achievement shop` }));
    expect(supabase.rpc).toHaveBeenCalledWith("set_feature", { feature_name: "shop", enabled: false });
    await vi.waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });

  it("reopens a closed one, and shows a refusal", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: "Only the Commissariat" } });
    renderWithIntl(<ul><FeatureSwitch feature="quota" name="Five-Year Plan" enabled={false} changed="Changed today" /></ul>);
    expect(screen.getByText("Changed today")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: `${admin("switches.reopen")}: Five-Year Plan` }));
    expect(supabase.rpc).toHaveBeenCalledWith("set_feature", { feature_name: "quota", enabled: true });
    expect(await screen.findByText("Only the Commissariat")).toBeVisible();
    expect(router.refresh).not.toHaveBeenCalled();
  });
});

describe("DailyBars", () => {
  it("names every day's value, and sums them up", () => {
    renderWithIntl(
      <DailyBars
        title="Active citizens"
        points={[
          { day: "2026-12-10", value: 3 },
          { day: "2026-12-11", value: 0 },
          { day: "2026-12-12", value: 7 },
        ]}
        locale="en"
        summary={({ total, peak }) => `Total ${total}, peak ${peak}`}
        tableLabels={{ show: "Table", day: "Day", value: "Value" }}
      />,
    );
    expect(screen.getByText("Total 10, peak 7")).toBeVisible();
    const bars = within(screen.getByRole("list", { name: "Active citizens" })).getAllByRole("listitem");
    expect(bars).toHaveLength(3);
    expect(bars[2]).toHaveTextContent(/Dec.*12.*: 7|12 Dec.*: 7/);
  });
});
