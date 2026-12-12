// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GameScreen } from "@/components/games/GameScreen";
import { useRouter } from "@/i18n/navigation";
import { interrogation } from "@/lib/games/interrogation";
import { newspeak } from "@/lib/games/newspeak";
import { quota } from "@/lib/games/quota";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";

vi.mock("@/i18n/navigation", () => ({
  useRouter: vi.fn(),
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

let router: FakeRouter;
let fetchMock: ReturnType<typeof vi.fn>;
const g = (key: string) => text("en", `games.${key}`);

function answer(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}
function sent(call = 0) {
  return JSON.parse((fetchMock.mock.calls[call][1] as RequestInit).body as string);
}

beforeEach(() => {
  router = fakeRouter();
  vi.mocked(useRouter).mockReturnValue(router as never);
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

describe("GameScreen", () => {
  it("asks visitors to log in for the daily puzzle, and deals them a practice one", async () => {
    const practice = quota.play({ numbers: [1, 2, 3, 4, 5, 6], target: 150 }, []);
    fetchMock.mockImplementation(() => answer({ ...practice, moves: [] }));
    renderWithIntl(<GameScreen slug="quota" title="Five-Year Plan" number={3} daily={null} />);

    // Visitors start on practice.
    expect(await screen.findByText("150")).toBeVisible();
    expect(sent()).toMatchObject({ mode: "practice", practice: { moves: [] } });

    await userEvent.click(screen.getByRole("tab", { name: "Today · #3" }));
    expect(screen.getByText(g("screen.loginForDaily"))).toBeVisible();
  });

  it("explains a refused move", async () => {
    const daily = newspeak.play({ answer: "party" }, []);
    fetchMock.mockImplementation(() => answer({ error: "not_a_word", ...daily }, 400));
    renderWithIntl(<GameScreen slug="newspeak" title="Newspeak" number={1} daily={daily} />);

    await userEvent.keyboard("qzxv{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(g("errors.not_a_word"));
    expect(sent()).toMatchObject({ mode: "daily", move: "qzxv" });
  });

  it("offers a shareable result and more practice once the daily game is over", async () => {
    const won = newspeak.play({ answer: "party" }, ["power", "party"]);
    renderWithIntl(<GameScreen slug="newspeak" title="Newspeak" number={7} daily={won} />);

    expect(screen.getByText(/Solved in 2 guesses/)).toBeVisible();
    const write = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
    await userEvent.click(screen.getByRole("button", { name: g("screen.share") }));
    expect(write).toHaveBeenCalledWith("Newspeak #7 2/8\n🟥⬛⬛⬛🟨\n🟥🟥🟥🟥🟥");
    expect(screen.getByRole("button", { name: g("screen.keepPlaying") })).toBeVisible();
  });
});

describe("Newspeak board", () => {
  it("sends a typed word from the on-screen keyboard", async () => {
    const daily = newspeak.play({ answer: "party" }, []);
    const after = newspeak.play({ answer: "party" }, ["pact"]);
    fetchMock.mockImplementation(() => answer(after));
    renderWithIntl(<GameScreen slug="newspeak" title="Newspeak" number={1} daily={daily} />);

    for (const letter of ["P", "A", "C", "T"]) {
      await userEvent.click(screen.getByRole("button", { name: letter }));
    }
    await userEvent.click(screen.getByRole("button", { name: g("newspeak.enter") }));

    await waitFor(() => expect(sent()).toMatchObject({ mode: "daily", move: "pact" }));
    expect(await screen.findByRole("row", { name: "pact" })).toBeVisible();
  });

  it("lays the keyboard out as QWERTY, with the language's own letters", async () => {
    renderWithIntl(
      <GameScreen
        slug="newspeak"
        title="Newspeak"
        number={1}
        daily={newspeak.play({ answer: "party" }, [])}
        language="es"
      />,
    );
    const letters = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label"))
      .filter((label): label is string => !!label && /^\p{L}$/u.test(label));
    expect(letters.join("")).toBe("QWERTYUIOPASDFGHJKLÑZXCVBNM");
  });

  it("changes language by reloading the page in it, keeping the tab", async () => {
    renderWithIntl(
      <GameScreen
        slug="newspeak"
        title="Newspeak"
        number={1}
        daily={newspeak.play({ answer: "party" }, [])}
        language="en"
      />,
    );
    expect(screen.getByRole("radio", { name: text("en", "common.language.en") })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: text("en", "common.language.ca") }));
    expect(router.replace).toHaveBeenCalledWith("/games/newspeak?lang=ca", { scroll: false });
  });

  it("shows the stickers a move has earned", async () => {
    const after = newspeak.play({ answer: "party" }, ["party"]);
    fetchMock.mockImplementation(() => answer({ ...after, stickers: ["newspeak-quick", "newspeak-won"] }));
    renderWithIntl(
      <GameScreen slug="newspeak" title="Newspeak" number={1} daily={newspeak.play({ answer: "party" }, [])} />,
    );
    await userEvent.keyboard("party{Enter}");

    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent(g("stickers.items.newspeak-quick.name"));
    expect(notice).toHaveTextContent(g("stickers.items.newspeak-won.name"));
    expect(within(notice).getByRole("link", { name: g("stickers.album.toAlbum") })).toHaveAttribute(
      "href",
      "/games/achievements",
    );
  });

  it("cannot send fewer than four letters", async () => {
    renderWithIntl(
      <GameScreen slug="newspeak" title="Newspeak" number={1} daily={newspeak.play({ answer: "party" }, [])} />,
    );
    await userEvent.keyboard("abc");
    expect(screen.getByRole("button", { name: g("newspeak.enter") })).toBeDisabled();
  });
});

describe("Interrogation board", () => {
  it("asks whether the number is higher, or accuses it", async () => {
    const daily = interrogation.play({ secret: 600, lieAt: 5 }, []);
    fetchMock.mockImplementation(() =>
      answer(interrogation.play({ secret: 600, lieAt: 5 }, [{ kind: "above", n: 500 }])),
    );
    renderWithIntl(<GameScreen slug="interrogation" title="The Interrogation" number={1} daily={daily} />);

    await userEvent.type(screen.getByLabelText(g("interrogation.numberLabel")), "500");
    await userEvent.click(screen.getByRole("button", { name: "Higher than 500?" }));
    await waitFor(() => expect(sent()).toMatchObject({ move: { kind: "above", n: 500 } }));
    expect(await screen.findByText("Is it higher than 500?")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Accuse 500" }));
    await waitFor(() => expect(sent(1)).toMatchObject({ move: { kind: "accuse", n: 500 } }));
  });
});

describe("Five-Year Plan board", () => {
  it("combines a number, an operation and another number", async () => {
    const puzzle = { numbers: [100, 7, 3, 2, 5, 1], target: 703 };
    fetchMock.mockImplementation(() => answer(quota.play(puzzle, [{ kind: "combine", a: 0, op: "*", b: 1 }])));
    renderWithIntl(<GameScreen slug="quota" title="Five-Year Plan" number={1} daily={quota.play(puzzle, [])} />);

    const numbers = within(screen.getByLabelText(g("quota.numbers")));
    await userEvent.click(numbers.getByRole("button", { name: "100" }));
    await userEvent.click(screen.getByRole("button", { name: g("quota.ops.multiply") }));
    await userEvent.click(numbers.getByRole("button", { name: "7" }));

    await waitFor(() =>
      expect(sent()).toMatchObject({ move: { kind: "combine", a: 0, op: "*", b: 1 } }),
    );
    expect(await numbers.findByRole("button", { name: "700" })).toBeVisible();
    expect(screen.getByText(/100 × 7 =/)).toBeVisible();
  });
});
