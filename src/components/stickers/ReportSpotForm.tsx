"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { MAX_STICKERS, STICKER_BUCKET, compressPhoto } from "@/lib/stickers";
import { LocationPicker, type PickedPlace } from "./LocationPicker";

type Position = { latitude: number; longitude: number; accuracy: number | null };
type LocationState =
  | { status: "locating" }
  | { status: "found"; position: Position }
  | { status: "error"; reason: "denied" | "unavailable" | "unsupported" };

function locate(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("unsupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: Number.isFinite(coords.accuracy) ? coords.accuracy : null,
        }),
      (error) => reject(new Error(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable")),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
    );
  });
}

/**
 * The "report a spot" button: takes a photo with the phone's camera, finds
 * where the citizen is standing, shrinks the photo and posts the spot.
 */
export function ReportSpotForm({ userId }: { userId: string }) {
  const t = useTranslations("stickers.report");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const [location, setLocation] = useState<LocationState | null>(null);
  // When the phone cannot say where it is, the citizen taps it on a map.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<PickedPlace | null>(null);
  const [count, setCount] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function findLocation() {
    setPicking(false);
    setPicked(null);
    setLocation({ status: "locating" });
    locate().then(
      (position) => setLocation({ status: "found", position }),
      (e: Error) =>
        setLocation({
          status: "error",
          reason: e.message === "denied" || e.message === "unsupported" ? e.message : "unavailable",
        }),
    );
  }

  function reset() {
    setPhoto(null);
    setPreview(null);
    setPhotoError(false);
    setLocation(null);
    setPicking(false);
    setPicked(null);
    setCount("1");
    setError(null);
    if (input.current) input.current.value = "";
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    reset();
    setDone(false);
    // Ask for the position straight away: the citizen is still standing there.
    findLocation();
    try {
      const small = await compressPhoto(file);
      setPhoto(small);
      setPreview(URL.createObjectURL(small));
    } catch {
      setPhotoError(true);
    }
  }

  const stickers = Number(count);
  const validCount = Number.isInteger(stickers) && stickers >= 1 && stickers <= MAX_STICKERS;
  const position: Position | null =
    location?.status === "found"
      ? location.position
      : picking && picked
        ? { ...picked, accuracy: null }
        : null;
  const ready = photo && position && validCount;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!photo || !position) return;
    if (!validCount) {
      setError(t("invalidCount", { max: MAX_STICKERS }));
      return;
    }
    setError(null);

    startTransition(async () => {
      const supabase = createClient();
      const extension = photo.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from(STICKER_BUCKET)
        .upload(path, photo, {
          contentType: photo.type,
          cacheControl: "31536000",
          upsert: false,
        });
      if (uploadError) {
        setError(uploadError.message);
        return;
      }

      const { error: postError } = await supabase.rpc("post_sticker_spot", {
        photo: path,
        lat: position.latitude,
        lng: position.longitude,
        accuracy: position.accuracy,
        stickers,
      });
      if (postError) {
        // Do not leave a photo behind that no spot uses.
        await supabase.storage.from(STICKER_BUCKET).remove([path]);
        setError(postError.message);
        return;
      }

      reset();
      setDone(true);
      router.refresh();
    });
  }

  const choosing = !photo && !photoError && location === null;

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        data-testid="sticker-photo-input"
        onChange={(e) => choose(e.target.files?.[0])}
      />

      {choosing && (
        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="font-display border border-party-red bg-party-red px-6 py-3 text-sm uppercase tracking-widest text-party-cream hover:bg-party-red-dark"
          >
            {t("takePhoto")}
          </button>
          <p className="text-xs text-party-cream/50">{t("hint")}</p>
          {done && <p className="text-sm text-atzar-gold">{t("posted")}</p>}
        </div>
      )}

      {!choosing && (
        <form onSubmit={submit} className="flex flex-col gap-4 sm:flex-row">
          <div className="sm:w-56 sm:shrink-0">
            {preview ? (
              // An object URL of the shrunk photo: next/image cannot load it.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt={t("previewAlt")}
                className="aspect-[3/4] w-full border border-party-cream/20 object-cover"
              />
            ) : (
              <div className="flex aspect-[3/4] w-full items-center justify-center border border-party-cream/20 p-4 text-center text-xs text-party-cream/50">
                {photoError ? t("photoError") : t("preparing")}
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div>
              <p className="mb-1 text-xs uppercase tracking-widest text-party-cream/50">
                {t("location")}
              </p>
              {location?.status === "locating" && (
                <p className="text-sm text-party-cream/70">{t("locating")}</p>
              )}
              {location?.status === "found" && (
                <p className="text-sm text-party-cream">
                  {location.position.latitude.toFixed(5)}, {location.position.longitude.toFixed(5)}
                  {location.position.accuracy !== null && (
                    <span className="ml-2 text-party-cream/50">
                      {t("accuracy", { metres: Math.round(location.position.accuracy) })}
                    </span>
                  )}
                </p>
              )}
              {location?.status === "error" && !picking && (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-sm text-party-red">{t(`locationError.${location.reason}`)}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPicking(true)}
                      className="font-display border border-party-red px-3 py-1.5 text-xs uppercase tracking-widest text-party-red hover:bg-party-red hover:text-party-cream"
                    >
                      {t("pickOnMap")}
                    </button>
                    {location.reason !== "unsupported" && (
                      <button
                        type="button"
                        onClick={findLocation}
                        className="font-display border border-party-cream/40 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black"
                      >
                        {t("retryLocation")}
                      </button>
                    )}
                  </div>
                </div>
              )}
              {location?.status === "error" && picking && (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-party-cream/70">
                    {picked ? (
                      <>
                        <span className="text-party-cream">
                          {picked.latitude.toFixed(5)}, {picked.longitude.toFixed(5)}
                        </span>
                        <span className="ml-2 text-party-cream/50">{t("pickedOnMap")}</span>
                      </>
                    ) : (
                      t("pickHint")
                    )}
                  </p>
                  <LocationPicker value={picked} onPick={setPicked} />
                </div>
              )}
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-widest text-party-cream/50">
                {t("count")}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_STICKERS}
                step={1}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className="w-28 border border-party-cream/30 bg-party-black px-3 py-2 text-party-cream focus:border-party-red focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={!ready || pending}
                className="font-display border border-party-red bg-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-black hover:text-party-red disabled:opacity-50"
              >
                {pending ? t("pending") : t("submit")}
              </button>
              <button
                type="button"
                onClick={reset}
                disabled={pending}
                className="font-display border border-party-cream/40 px-4 py-2 text-xs uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black disabled:opacity-50"
              >
                {t("cancel")}
              </button>
            </div>
            {error && <p className="text-xs text-party-red">{error}</p>}
          </div>
        </form>
      )}
    </div>
  );
}
