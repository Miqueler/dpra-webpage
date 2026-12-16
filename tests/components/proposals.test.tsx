// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProposalReview } from "@/components/admin/ProposalReview";
import { ProposalForm } from "@/components/proposals/ProposalForm";
import { WithdrawButton } from "@/components/proposals/WithdrawButton";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeQuery, fakeSupabase, routeTables, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const p = (key: string) => text("en", `proposals.${key}`);
const a = (key: string) => text("en", `admin.proposals.${key}`);

let supabase: FakeSupabase;
let router: FakeRouter;

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("ProposalForm", () => {
  async function fill() {
    await userEvent.selectOptions(screen.getByLabelText(p("form.category")), "market");
    await userEvent.type(screen.getByLabelText(p("form.title")), "  Dividends ");
    await userEvent.type(screen.getByLabelText(p("form.description")), "Pay shareholders weekly.");
  }

  it("sends a proposal with its category, trimmed", async () => {
    const insert = fakeQuery();
    routeTables(supabase, { proposals: insert });
    renderWithIntl(<ProposalForm meId="u1" />);
    expect(screen.getByRole("button", { name: p("form.submit") })).toBeDisabled();
    await fill();
    await userEvent.click(screen.getByRole("button", { name: p("form.submit") }));

    expect(insert.insert).toHaveBeenCalledWith({
      user_id: "u1",
      category: "market",
      title: "Dividends",
      description: "Pay shareholders weekly.",
    });
    expect(await screen.findByText(p("form.sent"))).toBeVisible();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("says when too many proposals are waiting", async () => {
    routeTables(supabase, { proposals: fakeQuery({ error: { message: "too_many_pending" } }) });
    renderWithIntl(<ProposalForm meId="u1" />);
    await fill();
    await userEvent.click(screen.getByRole("button", { name: p("form.submit") }));
    expect(await screen.findByText(p("form.tooMany"))).toBeVisible();
  });
});

describe("WithdrawButton", () => {
  it("deletes the proposal once confirmed", async () => {
    const query = fakeQuery();
    routeTables(supabase, { proposals: query });
    renderWithIntl(<WithdrawButton id="p1" title="Dividends" />);
    await userEvent.click(screen.getByRole("button", { name: p("mine.withdraw") }));
    expect(query.delete).toHaveBeenCalled();
    expect(query.eq).toHaveBeenCalledWith("id", "p1");
  });
});

describe("ProposalReview", () => {
  const props = { id: "p1", title: "Dividends", status: "pending" as const, rewarded: false, own: false };

  it("approves, rejects and marks implemented", async () => {
    renderWithIntl(<ProposalReview {...props} />);
    expect(screen.queryByRole("button", { name: a("reopen") })).toBeNull();
    for (const [label, verdict] of [
      ["accept", "accepted"],
      ["reject", "rejected"],
      ["implemented", "implemented"],
    ]) {
      await userEvent.click(screen.getByRole("button", { name: a(label) }));
      await waitFor(() =>
        expect(supabase.rpc).toHaveBeenCalledWith("review_proposal", { proposal_id: "p1", verdict }),
      );
    }
  });

  it("rewards with coins once confirmed", async () => {
    renderWithIntl(<ProposalReview {...props} status="accepted" />);
    const button = screen.getByRole("button", { name: a("reward") });
    await userEvent.type(screen.getByLabelText(a("rewardLabel")), "20000");
    expect(button).toBeDisabled();
    await userEvent.clear(screen.getByLabelText(a("rewardLabel")));
    await userEvent.type(screen.getByLabelText(a("rewardLabel")), "250");
    await userEvent.click(button);
    expect(window.confirm).toHaveBeenCalled();
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("reward_proposal", { proposal_id: "p1", coins: 250 }));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("explains why a reward was refused", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: "already_rewarded" } });
    renderWithIntl(<ProposalReview {...props} />);
    await userEvent.type(screen.getByLabelText(a("rewardLabel")), "10");
    await userEvent.click(screen.getByRole("button", { name: a("reward") }));
    expect(await screen.findByText(a("errors.already_rewarded"))).toBeVisible();
  });

  it("keeps a rewarded proposal implemented, and an admin's own unrewarded", () => {
    const { unmount } = renderWithIntl(<ProposalReview {...props} status="implemented" rewarded />);
    for (const label of ["accept", "reject", "reopen", "implemented", "reward"]) {
      expect(screen.queryByRole("button", { name: a(label) })).toBeNull();
    }
    expect(screen.getByRole("button", { name: a("delete") })).toBeVisible();
    unmount();

    renderWithIntl(<ProposalReview {...props} own />);
    expect(screen.queryByRole("button", { name: a("reward") })).toBeNull();
    expect(screen.getByRole("button", { name: a("accept") })).toBeVisible();
  });
});
