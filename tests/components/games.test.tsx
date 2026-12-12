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
    const daily = newspeak.play({ answer: "party", maxLetters: 8 }, []);
    fetchMock.mockImplementation(() => answer({ error: "not_a_word", ...daily }, 400));
    renderWithIntl(<GameScreen slug="newspeak" title="Newspeak" number={1} daily={daily} />);

    await userEvent.keyboard("qzxv{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(g("errors.not_a_word"));
    expect(sent()).toMatchObject({ mode: "daily", move: "qzxv" });
  });

  it("offers a shareable result and more practice once the daily game is over", async () => {
    const won = newspeak.play({ answer: "party", maxLetters: 8 }, ["power", "party"]);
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
    const daily = newspeak.play({ answer: "party", maxLetters: 8 }, []);
    const after = newspeak.play({ answer: "party", maxLetters: 8 }, ["pact"]);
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
        daily={newspeak.play({ answer: "party", maxLetters: 8 }, [])}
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
        daily={newspeak.play({ answer: "party", maxLetters: 8 }, [])}
        language="en"
      />,
    );
    expect(screen.getByRole("radio", { name: text("en", "common.language.en") })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: text("en", "common.language.ca") }));
    expect(router.replace).toHaveBeenCalledWith("/games/newspeak?lang=ca", { scroll: false });
  });

  it("shows the stickers a move has earned", async () => {
    const after = newspeak.play({ answer: "party", maxLetters: 8 }, ["party"]);
    fetchMock.mockImplementation(() => answer({ ...after, stickers: ["newspeak-quick", "newspeak-won"] }));
    renderWithIntl(
      <GameScreen slug="newspeak" title="Newspeak" number={1} daily={newspeak.play({ answer: "party", maxLetters: 8 }, [])} />,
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
      <GameScreen slug="newspeak" title="Newspeak" number={1} daily={newspeak.play({ answer: "party", maxLetters: 8 }, [])} />,
    );
    await userEvent.keyboard("abc");
    expect(screen.getByRole("button", { name: g("newspeak.enter") })).toBeDisabled();
  });

  it("hints that the daily word may have up to 8 letters, and stops typing there", async () => {
    renderWithIntl(
      <GameScreen slug="newspeak" title="Newspeak" number={1} daily={newspeak.play({ answer: "party", maxLetters: 8 }, [])} />,
    );
    expect(screen.getByText("The word has 4 to 8 letters: its length is secret. Type as many as you think it has.")).toBeVisible();
    // Eight tiles to fill in the row being typed, not just four.
    const row = screen.getByRole("row", { name: g("newspeak.current") });
    expect(row.children).toHaveLength(8);
    await userEvent.keyboard("abcdefghij");
    expect(row.textContent).toBe("abcdefgh");
    // The switch belongs to practice alone.
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("deals a practice word of any length when asked, and takes long guesses", async () => {
    const short = newspeak.play({ answer: "party", maxLetters: 8 }, []);
    const open = newspeak.play({ answer: "revolution", maxLetters: null }, []);
    fetchMock.mockImplementation((_url, init: RequestInit) =>
      answer({ ...(JSON.parse(init.body as string).practice.anyLength ? open : short), moves: [] }),
    );
    renderWithIntl(<GameScreen slug="newspeak" title="Newspeak" number={1} daily={null} />);

    const toggle = await screen.findByRole("switch", { name: new RegExp(g("newspeak.anyLength")) });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await waitFor(() => expect(sent()).toMatchObject({ mode: "practice", practice: { moves: [] } }));
    expect(sent().practice.anyLength).toBeUndefined();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(sent(1)).toMatchObject({ practice: { moves: [], anyLength: true } }));
    expect(await screen.findByText(g("newspeak.anyLengthHint"))).toBeVisible();

    await userEvent.keyboard("revolution");
    expect(screen.getByRole("row", { name: g("newspeak.current") }).textContent).toContain("revolution");
    fetchMock.mockImplementation(() =>
      answer({ ...newspeak.play({ answer: "revolution", maxLetters: null }, ["revolution"]), moves: ["revolution"] }),
    );
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(sent(2)).toMatchObject({ move: "revolution", practice: { anyLength: true } }));
    expect(await screen.findByText("revolution", { selector: "span.text-xl" })).toBeVisible();

    // Another puzzle keeps the length chosen.
    await userEvent.click(screen.getByRole("button", { name: g("screen.another") }));
    await waitFor(() => expect(sent(3)).toMatchObject({ practice: { moves: [], anyLength: true } }));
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

describe("Five-Year Plan's extra operators", () => {
  it("are switched on in practice, and an operation on one number applies at once", async () => {
    const puzzle = { numbers: [100, 7, 3, 2, 5, 1], target: 703 };
    fetchMock.mockImplementation((_url, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      const extra = body.practice?.extraOps === true;
      const moves = body.move ? [body.move] : [];
      return answer({ ...quota.play({ ...puzzle, extra }, moves), moves });
    });
    renderWithIntl(<GameScreen slug="quota" title="Five-Year Plan" number={1} daily={null} />);

    const toggle = await screen.findByRole("switch", { name: new RegExp(g("quota.extraOps")) });
    expect(screen.queryByRole("button", { name: g("quota.fns.factorial") })).toBeNull();
    await userEvent.click(toggle);
    await waitFor(() => expect(sent(1)).toMatchObject({ practice: { moves: [], extraOps: true } }));

    const numbers = within(await screen.findByLabelText(g("quota.numbers")));
    await userEvent.click(numbers.getByRole("button", { name: "3" }));
    await userEvent.click(screen.getByRole("button", { name: g("quota.fns.factorial") }));
    await waitFor(() =>
      expect(sent(2)).toMatchObject({ move: { kind: "apply", a: 2, fn: "factorial" }, practice: { extraOps: true } }),
    );
    expect(await screen.findByText("3! =")).toBeVisible();
  });
});
