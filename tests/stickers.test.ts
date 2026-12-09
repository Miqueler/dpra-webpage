import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_PHOTO_SIDE, fitWithin, formatBytes, stickerPhotoUrl } from "@/lib/stickers";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("fitWithin", () => {
  it("shrinks the longest side to the limit and keeps the proportions", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: MAX_PHOTO_SIDE, height: 1200 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: MAX_PHOTO_SIDE });
  });

  it("never enlarges a small photo", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("formatBytes", () => {
  it("picks a readable unit", () => {
    expect(formatBytes(512, "en")).toBe("512 B");
    expect(formatBytes(1536, "en")).toBe("1.5 kB");
    expect(formatBytes(250 * 1024 * 1024, "en")).toBe("250 MB");
    expect(formatBytes(1024 ** 3, "en")).toBe("1 GB");
  });

  it("uses the locale's decimal separator", () => {
    expect(formatBytes(1536, "ca")).toBe("1,5 kB");
  });
});

describe("stickerPhotoUrl", () => {
  it("points at the public bucket", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co/");
    expect(stickerPhotoUrl("u1/photo.webp")).toBe(
      "https://abc.supabase.co/storage/v1/object/public/sticker-photos/u1/photo.webp",
    );
  });
});
