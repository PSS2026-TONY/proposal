import { useEffect, useRef, useState } from "react";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/** Settings: Tile image (Lifetime Warranties section). Company-wide, stored in Blob. */
export function TileImageSettings() {
  const [uploaded, setUploaded] = useState<boolean | null>(null);
  const [version, setVersion] = useState(() => Date.now());
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function refresh() {
    try {
      const res = await fetch("/brand/warranty-tile/manage", { cache: "no-store" });
      const data = (await res.json()) as { uploaded?: boolean };
      setUploaded(Boolean(data.uploaded));
    } catch {
      setUploaded(null);
    }
    setVersion(Date.now());
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!ALLOWED.includes(file.type)) {
      setMessage("Use a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setMessage("The image is over 10 MB. Use a smaller file.");
      return;
    }
    setBusy(true);
    setMessage("Uploading...");
    try {
      const res = await fetch("/brand/warranty-tile/manage", {
        method: "POST",
        headers: { "content-type": file.type },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setMessage(res.ok ? "Tile image saved. New and saved proposals show it." : data.error || "The image could not be saved.");
      await refresh();
    } catch {
      setMessage("The image could not be saved. Try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function onReset() {
    setBusy(true);
    try {
      const res = await fetch("/brand/warranty-tile/manage", { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setMessage(res.ok ? "Back to the default tile image." : data.error || "The image could not be reset.");
      await refresh();
    } catch {
      setMessage("The image could not be reset. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="no-print space-y-3 rounded-card border border-line bg-card p-4 lg:col-span-2" data-testid="tile-settings">
      <h2 className="font-display text-lg font-semibold">Settings</h2>
      <p className="text-sm font-medium">Tile image (Lifetime Warranties section)</p>
      <p className="text-xs text-muted">
        One image for the whole Lifetime Warranties tile on every proposal. JPG, PNG, or WebP, up to 10 MB.
        Recommended 2112 x 1378 px (about 1.53:1).
      </p>
      <img
        src={"/brand/warranty-tile?v=" + version}
        alt="Current tile image"
        className="block h-auto w-full max-w-xl rounded-card border border-line"
      />
      <p className="text-xs text-muted">
        {uploaded === null ? "" : uploaded ? "Using the uploaded image." : "Using the default image."}
      </p>
      <div className="flex flex-wrap gap-2">
        <label className="cursor-pointer rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink">
          {uploaded ? "Replace image" : "Upload image"}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
        </label>
        <button
          type="button"
          disabled={busy || !uploaded}
          onClick={() => void onReset()}
          className="rounded-lg border border-line px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Reset to default
        </button>
      </div>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </section>
  );
}
