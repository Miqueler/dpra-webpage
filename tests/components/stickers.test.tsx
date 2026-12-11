// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CleanUnusedPhotosButton } from "@/components/admin/CleanUnusedPhotosButton";
import { AddConquest } from "@/components/stickers/AddConquest";
import { DeleteSpotButton } from "@/components/stickers/DeleteSpotButton";
import { LikeButton } from "@/components/stickers/LikeButton";
import { ReportSpotForm } from "@/components/stickers/ReportSpotForm";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressPhoto } from "@/lib/stickers";
import { text } from "../helpers/messages";
import { fakeRouter, renderWithIntl, type FakeRouter } from "../helpers/render";
import { fakeSupabase, type FakeSupabase } from "../helpers/supabase";

vi.mock("@/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
// jsdom has no canvas: the shrinking itself is left to the browser.
// Leaflet needs a real browser: a tap on the map is a button here.
vi.mock("@/components/stickers/LocationPicker", () => ({
  LocationPicker: ({ onPick }: { onPick: (place: { latitude: number; longitude: number }) => void }) => (
    <button type="button" onClick={() => onPick({ latitude: 41.39012, longitude: 2.11345 })}>
      tap the map
    </button>
  ),
}));
vi.mock("@/lib/stickers", async (original) => ({
  ...(await original<typeof import("@/lib/stickers")>()),
  compressPhoto: vi.fn(),
}));

let supabase: FakeSupabase;
let router: FakeRouter;
let getCurrentPosition: ReturnType<typeof vi.fn>;

const USER = "11111111-1111-1111-1111-111111111111";
const small = new Blob(["small"], { type: "image/webp" });

beforeEach(() => {
  supabase = fakeSupabase();
  router = fakeRouter();
  vi.mocked(createClient).mockReturnValue(supabase as never);
  vi.mocked(useRouter).mockReturnValue(router as never);
  vi.mocked(compressPhoto).mockResolvedValue(small);

  getCurrentPosition = vi.fn((success: PositionCallback) =>
    success({ coords: { latitude: 41.38461, longitude: 2.11632, accuracy: 8.4 } } as never),
  );
  Object.defineProperty(navigator, "geolocation", {
    value: { getCurrentPosition },
    configurable: true,
  });
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  // @ts-expect-error -- put back jsdom's navigator without geolocation
  delete navigator.geolocation;
});

const t = (key: string) => text("en", `stickers.${key}`);

async function takePhoto() {
  const photo = new File(["original"], "IMG_0001.jpg", { type: "image/jpeg" });
  await userEvent.upload(screen.getByTestId("sticker-photo-input"), photo);
  return photo;
}

describe("ReportSpotForm", () => {
  it("shrinks the photo, uploads it to the citizen's folder and reports the spot", async () => {
    renderWithIntl(<ReportSpotForm userId={USER} />);
    expect(screen.getByRole("button", { name: t("report.takePhoto") })).toBeVisible();

    const original = await takePhoto();
    expect(compressPhoto).toHaveBeenCalledWith(original);
    expect(await screen.findByText(/41\.38461, 2\.11632/)).toBeVisible();
    expect(screen.getByLabelText(t("report.count"))).toHaveValue(1);

    await userEvent.click(screen.getByRole("button", { name: t("report.submit") }));
    expect(await screen.findByText(t("report.posted"))).toBeVisible();

    expect(supabase.storage.from).toHaveBeenCalledWith("sticker-photos");
    const [path, body, options] = supabase.storage.bucket.upload.mock.calls[0] as unknown as [
      string,
      Blob,
      Record<string, unknown>,
    ];
    expect(path).toMatch(new RegExp(`^${USER}/[0-9a-f-]{36}\\.webp$`));
    expect(body).toBe(small);
    expect(options).toMatchObject({ contentType: "image/webp", upsert: false });

    expect(supabase.rpc).toHaveBeenCalledWith("post_sticker_spot", {
      photo: path,
      lat: 41.38461,
      lng: 2.11632,
      accuracy: 8.4,
      stickers: 1,
    });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("sends the number of stickers given", async () => {
    renderWithIntl(<ReportSpotForm userId={USER} />);
    await takePhoto();
    const count = await screen.findByLabelText(t("report.count"));
    await userEvent.clear(count);
    await userEvent.type(count, "4");
    await userEvent.click(await screen.findByRole("button", { name: t("report.submit") }));

    await waitFor(() => expect(supabase.rpc).toHaveBeenCalled());
    expect(supabase.rpc).toHaveBeenCalledWith("post_sticker_spot", expect.objectContaining({ stickers: 4 }));
  });

  it("cannot post until the location is known, and can ask again", async () => {
    getCurrentPosition.mockImplementationOnce(
      (_success: PositionCallback, failure: PositionErrorCallback) =>
        failure({ code: 1, PERMISSION_DENIED: 1 } as never),
    );
    renderWithIntl(<ReportSpotForm userId={USER} />);
    await takePhoto();

    expect(await screen.findByText(t("report.locationError.denied"))).toBeVisible();
    expect(screen.getByRole("button", { name: t("report.submit") })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: t("report.retryLocation") }));
    expect(await screen.findByText(/41\.38461/)).toBeVisible();
    expect(screen.getByRole("button", { name: t("report.submit") })).toBeEnabled();
  });

  it("lets the citizen choose the place on a map when the phone cannot find it", async () => {
    getCurrentPosition.mockImplementation(
      (_success: PositionCallback, failure: PositionErrorCallback) =>
        failure({ code: 2, PERMISSION_DENIED: 1 } as never),
    );
    renderWithIntl(<ReportSpotForm userId={USER} />);
    await takePhoto();

    expect(await screen.findByText(t("report.locationError.unavailable"))).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: t("report.pickOnMap") }));
    expect(screen.getByText(t("report.pickHint"))).toBeVisible();
    expect(screen.getByRole("button", { name: t("report.submit") })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "tap the map" }));
    expect(screen.getByText("41.39012, 2.11345")).toBeVisible();
    expect(screen.getByText(t("report.pickedOnMap"))).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: t("report.submit") }));
    expect(await screen.findByText(t("report.posted"))).toBeVisible();
    expect(supabase.rpc).toHaveBeenCalledWith(
      "post_sticker_spot",
      expect.objectContaining({ lat: 41.39012, lng: 2.11345, accuracy: null }),
    );
  });

  it("offers the map even when the browser cannot share a location at all", async () => {
    // @ts-expect-error -- a browser without geolocation
    delete navigator.geolocation;
    renderWithIntl(<ReportSpotForm userId={USER} />);
    await takePhoto();

    expect(await screen.findByText(t("report.locationError.unsupported"))).toBeVisible();
    expect(screen.queryByRole("button", { name: t("report.retryLocation") })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: t("report.pickOnMap") }));
    await userEvent.click(screen.getByRole("button", { name: "tap the map" }));
    expect(screen.getByRole("button", { name: t("report.submit") })).toBeEnabled();
  });

  it("takes the photo back out of storage when the spot is refused", async () => {
    supabase.rpc.mockResolvedValue({ error: { message: "Upload the photo before reporting the spot." } });
    renderWithIntl(<ReportSpotForm userId={USER} />);
    await takePhoto();
    await userEvent.click(await screen.findByRole("button", { name: t("report.submit") }));

    expect(await screen.findByText("Upload the photo before reporting the spot.")).toBeVisible();
    const [path] = supabase.storage.bucket.upload.mock.calls[0] as unknown as [string];
    expect(supabase.storage.bucket.remove).toHaveBeenCalledWith([path]);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("does not report the spot when the upload fails", async () => {
    supabase.storage.bucket.upload.mockResolvedValue({ error: { message: "Payload too large" } });
    renderWithIntl(<ReportSpotForm userId={USER} />);
    await takePhoto();
    await userEvent.click(await screen.findByRole("button", { name: t("report.submit") }));

    expect(await screen.findByText("Payload too large")).toBeVisible();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("says so when the photo cannot be read", async () => {
    vi.mocked(compressPhoto).mockRejectedValue(new Error("decode"));
    renderWithIntl(<ReportSpotForm userId={USER} />);
    await takePhoto();

    expect(await screen.findByText(t("report.photoError"))).toBeVisible();
    expect(screen.getByRole("button", { name: t("report.submit") })).toBeDisabled();
  });
});

describe("DeleteSpotButton", () => {
  it("deletes the spot, then its photo, after confirmation", async () => {
    supabase.rpc.mockResolvedValue({ data: "u1/photo.webp", error: null });
    renderWithIntl(<DeleteSpotButton spotId="s1" />);
    await userEvent.click(screen.getByRole("button", { name: t("delete.button") }));
    expect(supabase.rpc).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: t("delete.confirmButton") }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(supabase.rpc).toHaveBeenCalledWith("delete_sticker_spot", { spot_id: "s1" });
    expect(supabase.storage.bucket.remove).toHaveBeenCalledWith(["u1/photo.webp"]);
  });

  it("leaves the photo alone when the spot is not deleted", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "Only the Commissariat may remove sticker spots." },
    });
    renderWithIntl(<DeleteSpotButton spotId="s1" />);
    await userEvent.click(screen.getByRole("button", { name: t("delete.button") }));
    await userEvent.click(screen.getByRole("button", { name: t("delete.confirmButton") }));

    expect(
      await screen.findByText("Only the Commissariat may remove sticker spots."),
    ).toBeVisible();
    expect(supabase.storage.bucket.remove).not.toHaveBeenCalled();
  });
});

describe("CleanUnusedPhotosButton", () => {
  it("deletes the photos no spot uses", async () => {
    supabase.rpc.mockResolvedValue({ data: ["u1/a.webp", "u2/b.webp"], error: null });
    renderWithIntl(<CleanUnusedPhotosButton />);
    await userEvent.click(
      screen.getByRole("button", { name: text("en", "admin.stickerStorage.clean") }),
    );

    expect(await screen.findByText("2 photos deleted.")).toBeVisible();
    expect(supabase.rpc).toHaveBeenCalledWith("unused_sticker_photos");
    expect(supabase.storage.bucket.remove).toHaveBeenCalledWith(["u1/a.webp", "u2/b.webp"]);
    expect(router.refresh).toHaveBeenCalled();
  });
});

describe("LikeButton", () => {
  const feed = (key: string) => text("en", `stickers.feed.${key}`);

  it("likes a conquest at once, then shows the server's count", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: [{ liked: true, likes: 5 }], error: null } as never);
    renderWithIntl(<LikeButton spotId="s1" liked={false} likes={3} />);
    const button = screen.getByRole("button", { name: feed("like") });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(button).toHaveTextContent("3 likes");

    await userEvent.click(button);
    expect(supabase.rpc).toHaveBeenCalledWith("toggle_sticker_like", { spot: "s1" });
    const unlike = await screen.findByRole("button", { name: feed("unlike") });
    expect(unlike).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(unlike).toHaveTextContent("5 likes"));
  });

  it("takes a like back", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: [{ liked: false, likes: 0 }], error: null } as never);
    renderWithIntl(<LikeButton spotId="s1" liked likes={1} />);
    await userEvent.click(screen.getByRole("button", { name: feed("unlike") }));
    expect(await screen.findByRole("button", { name: feed("like") })).toHaveTextContent("0 likes");
  });

  it("goes back to how it was if the like fails", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "nope" } } as never);
    renderWithIntl(<LikeButton spotId="s1" liked={false} likes={2} />);
    await userEvent.click(screen.getByRole("button", { name: feed("like") }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: feed("like") })).toHaveTextContent("2 likes"),
    );
  });
});

describe("AddConquest", () => {
  it("opens the report form from a button, and closes it again", async () => {
    renderWithIntl(<AddConquest userId={USER} />);
    const open = screen.getByRole("button", { name: text("en", "stickers.add.button") });
    expect(open).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(text("en", "stickers.report.title"))).not.toBeInTheDocument();

    await userEvent.click(open);
    const close = screen.getByRole("button", { name: text("en", "stickers.add.close") });
    expect(close).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("add-conquest")).not.toBeNull();

    await userEvent.click(close);
    expect(document.getElementById("add-conquest")).toBeNull();
  });
});
