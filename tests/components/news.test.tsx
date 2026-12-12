// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BulletinEditorToggle } from "@/components/admin/BulletinEditorToggle";
import { NewsActions } from "@/components/news/NewsActions";
import { NewsForm } from "@/components/news/NewsForm";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeSupabase, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

let supabase: FakeSupabase;
let router: FakeRouter;

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
});

const t = (key: string) => text("en", `news.${key}`);
const issue = { id: "b1", title: "Harvest", body: "Exceeds plan.", kind: "bulletin" as const };

describe("NewsForm", () => {
  it("publishes a new issue, clears the form and refreshes", async () => {
    renderWithIntl(<NewsForm />);
    await userEvent.type(screen.getByLabelText(t("form.title")), "Harvest");
    await userEvent.type(screen.getByLabelText(t("form.body")), "Exceeds plan.");
    await userEvent.click(screen.getByRole("button", { name: t("form.publish") }));

    expect(await screen.findByText(t("form.posted"))).toBeVisible();
    expect(supabase.rpc).toHaveBeenCalledWith("post_bulletin", {
      bulletin_title: "Harvest",
      bulletin_body: "Exceeds plan.",
      bulletin_kind: "bulletin",
    });
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(t("form.title"))).toHaveValue("");
  });

  it("publishes a website update when told it is one", async () => {
    renderWithIntl(<NewsForm />);
    await userEvent.click(screen.getByLabelText(t("kinds.update")));
    expect(screen.getByText(t("form.kindHints.update"))).toBeVisible();
    await userEvent.type(screen.getByLabelText(t("form.title")), "New admin console");
    await userEvent.type(screen.getByLabelText(t("form.body")), "Tabs.");
    await userEvent.click(screen.getByRole("button", { name: t("form.publish") }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(supabase.rpc).toHaveBeenCalledWith("post_bulletin", {
      bulletin_title: "New admin console",
      bulletin_body: "Tabs.",
      bulletin_kind: "update",
    });
  });

  it("does not send an empty issue", async () => {
    renderWithIntl(<NewsForm />);
    await userEvent.type(screen.getByLabelText(t("form.title")), "Only a headline");
    await userEvent.click(screen.getByRole("button", { name: t("form.publish") }));

    expect(screen.getByText(t("form.empty"))).toBeVisible();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("shows the error when posting is refused", async () => {
    supabase.rpc.mockResolvedValue({
      error: { message: "Only bulletin editors may post the bulletin." },
    });
    renderWithIntl(<NewsForm />);
    await userEvent.type(screen.getByLabelText(t("form.title")), "Harvest");
    await userEvent.type(screen.getByLabelText(t("form.body")), "Exceeds plan.");
    await userEvent.click(screen.getByRole("button", { name: t("form.publish") }));

    expect(
      await screen.findByText("Only bulletin editors may post the bulletin."),
    ).toBeVisible();
    expect(router.refresh).not.toHaveBeenCalled();
    expect(screen.getByLabelText(t("form.title"))).toHaveValue("Harvest");
  });
});

describe("NewsActions", () => {
  it("edits an issue in place", async () => {
    renderWithIntl(<NewsActions bulletin={issue} />);
    await userEvent.click(screen.getByRole("button", { name: t("actions.edit") }));

    const title = screen.getByLabelText(t("form.title"));
    expect(title).toHaveValue("Harvest");
    await userEvent.clear(title);
    await userEvent.type(title, "Record harvest");
    await userEvent.click(screen.getByRole("button", { name: t("form.save") }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(supabase.rpc).toHaveBeenCalledWith("update_bulletin", {
      bulletin_id: "b1",
      bulletin_title: "Record harvest",
      bulletin_body: "Exceeds plan.",
      bulletin_kind: "bulletin",
    });
    expect(screen.queryByLabelText(t("form.title"))).toBeNull();
  });

  it("deletes an issue only after confirmation", async () => {
    renderWithIntl(<NewsActions bulletin={issue} />);
    await userEvent.click(screen.getByRole("button", { name: t("actions.delete") }));
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(screen.getByText(t("actions.confirm"))).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: t("actions.confirmButton") }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(supabase.rpc).toHaveBeenCalledWith("delete_bulletin", { bulletin_id: "b1" });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("leaves the post's own page once it is deleted", async () => {
    renderWithIntl(<NewsActions bulletin={issue} afterDelete="/news" />);
    await userEvent.click(screen.getByRole("button", { name: t("actions.delete") }));
    await userEvent.click(screen.getByRole("button", { name: t("actions.confirmButton") }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/news"));
  });
});

describe("BulletinEditorToggle", () => {
  const admin = (key: string) => text("en", `admin.bulletinEditor.${key}`);

  it("lets a citizen publish the bulletin", async () => {
    renderWithIntl(<BulletinEditorToggle userId="u1" enabled={false} />);
    expect(screen.getByText(admin("offHint"))).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: admin("grant") }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(supabase.rpc).toHaveBeenCalledWith("set_bulletin_editor", {
      target_user: "u1",
      allowed: true,
    });
  });

  it("stops a citizen publishing the bulletin", async () => {
    renderWithIntl(<BulletinEditorToggle userId="u1" enabled />);
    await userEvent.click(screen.getByRole("button", { name: admin("revoke") }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(supabase.rpc).toHaveBeenCalledWith("set_bulletin_editor", {
      target_user: "u1",
      allowed: false,
    });
  });
});
