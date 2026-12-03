"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type SlideshowPhotoRecord = {
  id: string;
  alt: string;
  sortOrder: number;
  albumId: string;
};

export type SlideshowAlbumRecord = {
  id: string;
  name: string;
  description: string;
  coverPhotoId: string | null;
  photoCount: number;
};

async function readResult(response: Response) {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The slideshow could not be changed.");
  return result;
}

export function HomepageSlideshowManager({ photos, albums }: { photos: SlideshowPhotoRecord[]; albums: SlideshowAlbumRecord[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The slideshow could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-3 rounded-2xl border border-white/20 bg-[var(--bits-navy)] p-3 text-white">
      <summary className="min-h-11 cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold text-[var(--bits-gold)]">
        Manage slideshow
      </summary>
      <div className="space-y-4 p-2">
        <p className="text-sm text-white/80">Add photos of our church family. Visitors see them in the homepage slideshow and on the Church Family page. JPEG, PNG, or WebP, up to 12 MB. Twelve photos is the limit.</p>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const selected = (form.elements.namedItem("photo") as HTMLInputElement).files?.[0];
          const formData = new FormData(form);
          const description = String(formData.get("description") ?? "");
          const albumId = String(formData.get("album") ?? "");
          if (!selected) { setError("Choose a photo first."); return; }
          if (!albumId) { setError("Choose an album first."); return; }
          void run(async () => {
            const response = await fetch("/api/homepage-slideshow", {
              method: "POST",
              body: selected,
              headers: {
                "Content-Type": selected.type || "application/octet-stream",
                "x-photo-description": encodeURIComponent(description),
                "x-photo-album": albumId,
              },
            });
            await readResult(response);
            form.reset();
            setPreview(null);
            setMessage("Photo added to the slideshow.");
          });
        }}>
          <label className="block text-sm font-medium">Photo
            <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy}
              className="mt-1 block w-full rounded-lg border border-white/30 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-[var(--bits-navy)]"
              onChange={(event) => {
                const selected = event.target.files?.[0];
                setPreview(selected ? URL.createObjectURL(selected) : null);
                setError("");
              }} />
          </label>
          {preview ? (
            // Local preview of a file the administrator just chose. It is not a remote image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="max-h-40 w-full rounded-lg object-contain" />
          ) : null}
          <label className="block text-sm font-medium">Album
            <select name="album" required disabled={busy} defaultValue="" className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-[var(--bits-navy)]">
              <option value="" disabled>Choose an album</option>
              {albums.map((album) => <option key={album.id} value={album.id}>{album.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Photo description
            <input name="description" required maxLength={200} disabled={busy} placeholder="For example: Fellowship lunch after service"
              className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-[var(--bits-navy)]" />
          </label>
          <button disabled={busy} type="submit" className="min-h-11 rounded-lg bg-[var(--bits-gold)] px-4 py-2 text-sm font-bold text-[var(--bits-navy)] disabled:opacity-60">
            {busy ? "Saving…" : "Add to slideshow"}
          </button>
        </form>
        {photos.length === 0 ? <p className="text-sm text-white/80">No church family photos yet. Visitors will not see an empty slideshow.</p> : null}
        <ul className="space-y-3">
          {photos.map((photo) => (
            <li key={photo.id} className="flex gap-3 rounded-xl border border-white/15 p-2">
              <Image src={`/api/homepage-slideshow/${photo.id}`} alt="" width={96} height={64} unoptimized className="h-16 w-24 rounded-md object-cover" />
              <div className="min-w-0 flex-1">
                <p className="text-sm">{photo.alt}</p>
                <p className="text-xs text-white/70">{albums.find((album) => album.id === photo.albumId)?.name ?? "Album"}</p>
                <label className="mt-2 block text-xs font-medium">Move to album
                  <select name={`album-${photo.id}`} defaultValue={photo.albumId} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-sm text-[var(--bits-navy)]" onChange={(event) => {
                    const albumId = event.target.value;
                    if (!albumId || albumId === photo.albumId) return;
                    void run(async () => {
                      await readResult(await fetch("/api/homepage-slideshow", {
                        method: "POST",
                        headers: { "Content-Type": "application/json", "x-slideshow-action": "move" },
                        body: JSON.stringify({ id: photo.id, albumId }),
                      }));
                      setMessage("Photo moved to the selected album.");
                    });
                  }}>
                    {albums.map((album) => <option key={album.id} value={album.id}>{album.name}</option>)}
                  </select>
                </label>
                <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => {
                  event.preventDefault();
                  const description = String(new FormData(event.currentTarget).get("description") ?? "");
                  void run(async () => {
                    await readResult(await fetch("/api/homepage-slideshow", {
                      method: "POST",
                      headers: { "Content-Type": "application/json", "x-slideshow-action": "update-photo" },
                      body: JSON.stringify({ id: photo.id, description }),
                    }));
                    setMessage("Photo description saved.");
                  });
                }}>
                  <label className="min-w-0 flex-1 text-xs font-medium">Photo description
                    <input name="description" required maxLength={200} defaultValue={photo.alt} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-sm text-[var(--bits-navy)]" />
                  </label>
                  <button disabled={busy} type="submit" className="min-h-11 rounded-lg border border-white/40 px-3 text-sm">Save description</button>
                </form>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" disabled={busy || photos.filter((item) => item.albumId === photo.albumId).findIndex((item) => item.id === photo.id) === 0} className="min-h-11 rounded-lg border border-white/40 px-3 text-sm disabled:opacity-40" onClick={() => {
                    const ids = photos.filter((item) => item.albumId === photo.albumId).map((item) => item.id);
                    const folderIndex = ids.indexOf(photo.id);
                    [ids[folderIndex - 1], ids[folderIndex]] = [ids[folderIndex], ids[folderIndex - 1]];
                    void run(async () => { await readResult(await fetch("/api/homepage-slideshow", { method: "POST", headers: { "Content-Type": "application/json", "x-slideshow-action": "reorder" }, body: JSON.stringify({ albumId: photo.albumId, ids }) })); setMessage("Folder order saved."); });
                  }}>Move earlier</button>
                  <button type="button" disabled={busy || photos.filter((item) => item.albumId === photo.albumId).findIndex((item) => item.id === photo.id) === photos.filter((item) => item.albumId === photo.albumId).length - 1} className="min-h-11 rounded-lg border border-white/40 px-3 text-sm disabled:opacity-40" onClick={() => {
                    const ids = photos.filter((item) => item.albumId === photo.albumId).map((item) => item.id);
                    const folderIndex = ids.indexOf(photo.id);
                    [ids[folderIndex + 1], ids[folderIndex]] = [ids[folderIndex], ids[folderIndex + 1]];
                    void run(async () => { await readResult(await fetch("/api/homepage-slideshow", { method: "POST", headers: { "Content-Type": "application/json", "x-slideshow-action": "reorder" }, body: JSON.stringify({ albumId: photo.albumId, ids }) })); setMessage("Folder order saved."); });
                  }}>Move later</button>
                  <button type="button" disabled={busy} className="min-h-11 rounded-lg border border-white/40 px-3 text-sm" onClick={() => {
                    if (!window.confirm("Remove this photo from the slideshow?")) return;
                    void run(async () => { await readResult(await fetch(`/api/homepage-slideshow/${photo.id}`, { method: "DELETE" })); setMessage("Photo removed."); });
                  }}>Remove</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-3">
          <p className="text-sm font-semibold text-[var(--bits-gold)]">Albums</p>
          {albums.map((album) => (
            <form key={album.id} className="space-y-2 rounded-xl border border-white/15 p-3" onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              const cover = String(formData.get("cover") ?? "");
              void run(async () => {
                await readResult(await fetch("/api/homepage-slideshow", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", "x-slideshow-action": "update-album" },
                  body: JSON.stringify({
                    id: album.id,
                    name: String(formData.get("name") ?? ""),
                    description: String(formData.get("description") ?? ""),
                    coverPhotoId: cover || null,
                  }),
                }));
                setMessage("Album saved.");
              });
            }}>
              <label className="block text-sm font-medium">Album name
                <input name="name" required maxLength={80} defaultValue={album.name} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-[var(--bits-navy)]" />
              </label>
              <label className="block text-sm font-medium">Album description
                <input name="description" required maxLength={240} defaultValue={album.description} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-[var(--bits-navy)]" />
              </label>
              <label className="block text-sm font-medium">Cover photo
                <select name="cover" defaultValue={album.coverPhotoId ?? ""} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-[var(--bits-navy)]">
                  <option value="">First photo in this album</option>
                  {photos.filter((photo) => photo.albumId === album.id).map((photo) => (
                    <option key={photo.id} value={photo.id}>{photo.alt}</option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button disabled={busy || !album.id} type="submit" className="min-h-11 rounded-lg border border-white/40 px-3 text-sm font-semibold disabled:opacity-40">Save folder</button>
                <button disabled={busy || albums.findIndex((item) => item.id === album.id) === 0} type="button" className="min-h-11 rounded-lg border border-white/40 px-3 text-sm disabled:opacity-40" onClick={() => {
                  const ids = albums.map((item) => item.id);
                  const folderIndex = ids.indexOf(album.id);
                  [ids[folderIndex - 1], ids[folderIndex]] = [ids[folderIndex], ids[folderIndex - 1]];
                  void run(async () => { await readResult(await fetch("/api/homepage-slideshow", { method: "POST", headers: { "Content-Type": "application/json", "x-slideshow-action": "reorder-folders" }, body: JSON.stringify({ ids }) })); setMessage("Folder order saved."); });
                }}>Move earlier</button>
                <button disabled={busy || albums.findIndex((item) => item.id === album.id) === albums.length - 1} type="button" className="min-h-11 rounded-lg border border-white/40 px-3 text-sm disabled:opacity-40" onClick={() => {
                  const ids = albums.map((item) => item.id);
                  const folderIndex = ids.indexOf(album.id);
                  [ids[folderIndex + 1], ids[folderIndex]] = [ids[folderIndex], ids[folderIndex + 1]];
                  void run(async () => { await readResult(await fetch("/api/homepage-slideshow", { method: "POST", headers: { "Content-Type": "application/json", "x-slideshow-action": "reorder-folders" }, body: JSON.stringify({ ids }) })); setMessage("Folder order saved."); });
                }}>Move later</button>
                <button disabled={busy || !album.id} type="button" className="min-h-11 rounded-lg border border-white/40 px-3 text-sm" onClick={() => {
                  const confirmed = album.photoCount > 0
                    ? window.confirm("Delete this folder and all photos inside it? This cannot be undone. Move the photos to another folder first if you want to keep them.")
                    : window.confirm("Delete this empty folder?");
                  if (!confirmed) return;
                  void run(async () => {
                    await readResult(await fetch("/api/homepage-slideshow", {
                      method: "POST",
                      headers: { "Content-Type": "application/json", "x-slideshow-action": "delete-folder" },
                      body: JSON.stringify({ id: album.id, deletePhotos: album.photoCount > 0 }),
                    }));
                    setMessage("Folder deleted.");
                  });
                }}>Delete folder</button>
              </div>
            </form>
          ))}
        </div>
        {error ? <p role="alert" className="text-sm">{error}</p> : null}
        <p role="status" className="text-sm">{message}</p>
      </div>
    </details>
  );
}
