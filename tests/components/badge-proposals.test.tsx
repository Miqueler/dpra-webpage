// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BadgeProposalReview } from "@/components/admin/BadgeProposalReview";
import { ProposeBadgeForm } from "@/components/atzar/ProposeBadgeForm";
import { WithdrawProposalButton } from "@/components/atzar/WithdrawProposalButton";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeQuery, fakeSupabase, routeTables, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const form = (key: string) => text("en", `atzar.proposals.form.${key}`);
const review = (key: string) => text("en", `admin.badgeProposals.${key}`);

let supabase: FakeSupabase;
let router: FakeRouter;

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function fill(title: string, description: string) {
  await userEvent.type(screen.getByLabelText(form("title")), title);
  await userEvent.type(screen.getByLabelText(form("description")), description);
}

describe("ProposeBadgeForm", () => {
  it("cannot be sent without a title and a description", async () => {
    renderWithIntl(<ProposeBadgeForm meId="u1" />);
    const submit = screen.getByRole("button", { name: form("submit") });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(form("title")), "Perfect");
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(form("description")), "   ");
    expect(submit).toBeDisabled();
  });

  it("sends the proposal, trimmed, and clears the form", async () => {
    const proposals = fakeQuery();
    routeTables(supabase, { badge_proposals: proposals });
    renderWithIntl(<ProposeBadgeForm meId="u1" />);
    await fill("  Perfect number ", "Equals the sum of its divisors. ");
    await userEvent.click(screen.getByRole("button", { name: form("submit") }));

    expect(await screen.findByText(form("sent"))).toBeVisible();
    expect(proposals.insert).toHaveBeenCalledWith({
      user_id: "u1",
      title: "Perfect number",
      description: "Equals the sum of its divisors.",
    });
    expect(screen.getByLabelText(form("title"))).toHaveValue("");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("says when too many proposals are already waiting", async () => {
    routeTables(supabase, { badge_proposals: fakeQuery({ error: { message: "too_many_pending" } }) });
    renderWithIntl(<ProposeBadgeForm meId="u1" />);
    await fill("Perfect", "Sum of divisors");
    await userEvent.click(screen.getByRole("button", { name: form("submit") }));
    expect(await screen.findByText(form("tooMany"))).toBeVisible();
    expect(screen.getByLabelText(form("title"))).toHaveValue("Perfect");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("says when the proposal could not be sent", async () => {
    routeTables(supabase, { badge_proposals: fakeQuery({ error: { message: "network" } }) });
    renderWithIntl(<ProposeBadgeForm meId="u1" />);
    await fill("Perfect", "Sum of divisors");
    await userEvent.click(screen.getByRole("button", { name: form("submit") }));
    expect(await screen.findByText(form("failed"))).toBeVisible();
  });
});

describe("WithdrawProposalButton", () => {
  it("withdraws the proposal once confirmed", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    const proposals = fakeQuery();
    routeTables(supabase, { badge_proposals: proposals });
    renderWithIntl(<WithdrawProposalButton id="p1" title="Perfect" />);
    await userEvent.click(screen.getByRole("button", { name: text("en", "atzar.proposals.mine.withdraw") }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(proposals.delete).toHaveBeenCalled();
    expect(proposals.eq).toHaveBeenCalledWith("id", "p1");
  });

  it("does nothing when the citizen changes their mind", async () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    renderWithIntl(<WithdrawProposalButton id="p1" title="Perfect" />);
    await userEvent.click(screen.getByRole("button", { name: text("en", "atzar.proposals.mine.withdraw") }));
    expect(supabase.from).not.toHaveBeenCalled();
  });
});

describe("BadgeProposalReview", () => {
  it("offers to approve or reject a pending proposal", async () => {
    renderWithIntl(<BadgeProposalReview id="p1" title="Perfect" status="pending" />);
    expect(screen.queryByRole("button", { name: review("reopen") })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: review("accept") }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(supabase.rpc).toHaveBeenCalledWith("review_badge_proposal", { proposal_id: "p1", verdict: "accepted" });
  });

  it("puts a reviewed proposal back under review", async () => {
    renderWithIntl(<BadgeProposalReview id="p1" title="Perfect" status="rejected" />);
    expect(screen.queryByRole("button", { name: review("reject") })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: review("reopen") }));
    await waitFor(() =>
      expect(supabase.rpc).toHaveBeenCalledWith("review_badge_proposal", { proposal_id: "p1", verdict: "pending" }),
    );
  });

  it("shows the error when the review is refused", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: "Only the Commissariat may review badge proposals." } });
    renderWithIntl(<BadgeProposalReview id="p1" title="Perfect" status="pending" />);
    await userEvent.click(screen.getByRole("button", { name: review("reject") }));
    expect(await screen.findByText("Only the Commissariat may review badge proposals.")).toBeVisible();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("deletes a proposal once confirmed", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    const proposals = fakeQuery();
    routeTables(supabase, { badge_proposals: proposals });
    renderWithIntl(<BadgeProposalReview id="p1" title="Perfect" status="accepted" />);
    await userEvent.click(screen.getByRole("button", { name: review("delete") }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(proposals.delete).toHaveBeenCalled();
  });
});
