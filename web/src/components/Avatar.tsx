"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ApiError } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useVault } from "@/lib/vault";
import styles from "./Avatar.module.css";

const ALLOWED = ["image/png", "image/jpeg", "image/webp"];
const MAX_PICK_BYTES = 5 * 1024 * 1024; // the file you pick; what's uploaded is much smaller
const SIZE = 256; // stored as a 256x256 square

function readAsDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
}

/**
 * Crops the picked photo to a centered square and shrinks it to 256x256 before upload, so a
 * 4 MB phone photo becomes about 20-60 KB. Re-drawing it also drops the photo's metadata
 * (camera details, GPS location) because only the pixels are kept.
 */
async function prepareAvatar(file: File): Promise<Blob> {
  if (!ALLOWED.includes(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
  if (file.size > MAX_PICK_BYTES) throw new Error("That picture is over 5 MB. Choose a smaller one.");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That file couldn't be read as an image.");
  }

  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't process the picture.");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();

  // WebP is smallest; browsers that can't make WebP fall back to JPEG.
  let blob = await canvasToBlob(canvas, "image/webp");
  if (!blob || blob.type !== "image/webp") blob = await canvasToBlob(canvas, "image/jpeg");
  if (!blob) throw new Error("Your browser couldn't process the picture.");
  return blob;
}

/** The saved picture as a data: URL, or null when there isn't one (the API answers 404). */
function useAvatarSrc() {
  const { canEdit, avatarVersion, getAvatar } = useVault();
  return useLoad<string | null>(canEdit ? `avatar:${avatarVersion}` : null, async (signal) => {
    try {
      return await readAsDataUrl(await getAvatar(signal));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  });
}

/** Your picture in a circle, or your first initial when you haven't added one. */
export function Avatar({ name, size }: { name: string; size: number }) {
  const avatar = useAvatarSrc();
  const src = avatar.status === "ready" ? avatar.data : null;
  return (
    <span className={styles.avatar} style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
      {src ? (
        // A data: URL made from the API's answer: next/image can't optimize it, so a plain img is right here.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} />
      ) : (
        name.trim().charAt(0).toUpperCase() || "?"
      )}
    </span>
  );
}

/** The Profile picture section of Settings. */
export function AvatarSettings({ name }: { name: string }) {
  const { uploadAvatar, removeAvatar } = useVault();
  const avatar = useAvatarSrc();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hasPicture = avatar.status === "ready" && avatar.data !== null;

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so picking the same file again still triggers a change
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      await uploadAvatar(await prepareAvatar(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the picture");
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    setError("");
    setBusy(true);
    try {
      await removeAvatar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the picture");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.settings}>
      <Avatar name={name} size={88} />
      <div>
        <div className={styles.buttons}>
          <button type="button" className="btn btn-primary" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? "Saving…" : hasPicture ? "Change picture" : "Upload picture"}
          </button>
          {hasPicture && (
            <button type="button" className="btn" onClick={onRemove} disabled={busy}>
              Remove
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={onPick}
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Choose a profile picture"
        />
        <p className={styles.hint}>PNG, JPEG or WebP, up to 5 MB. It&apos;s cropped to a square and only you can see it.</p>
        {avatar.status === "error" && <p className={styles.error}>{avatar.error}</p>}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
