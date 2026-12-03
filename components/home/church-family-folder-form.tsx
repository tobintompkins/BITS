"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function ChurchFamilyFolderForm() {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) nameRef.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    setError("");
    setBusy(false);
    buttonRef.current?.focus();
  }

  return (
    <div className={open ? "w-full" : "shrink-0"}>
      <button
        ref={buttonRef}
        type="button"
        className="min-h-11 rounded-xl bg-[var(--bits-gold)] px-4 py-2 text-sm font-bold text-[var(--bits-navy)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        aria-expanded={open}
        aria-controls={titleId}
        onClick={() => {
          setMessage("");
          setError("");
          setOpen(true);
        }}
      >
        Create New Folder
      </button>
      {message ? <p role="status" className="mt-3 text-sm font-semibold text-[var(--bits-gold)]">{message}</p> : null}
      {open ? (
        <form
          className="mt-4 space-y-3 rounded-2xl border border-white/20 bg-[var(--bits-navy)] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            setBusy(true);
            setError("");
            void (async () => {
              try {
                const response = await fetch("/api/homepage-slideshow", {
                  method: "POST",
                  headers: { "x-slideshow-action": "create-folder" },
                  body: data,
                });
                const result = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(result.error || "The folder could not be created.");
                form.reset();
                setOpen(false);
                setMessage("Folder created.");
                router.refresh();
                buttonRef.current?.focus();
              } catch (failure) {
                setError(failure instanceof Error ? failure.message : "The folder could not be created.");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          <p id={titleId} className="text-sm font-semibold text-[var(--bits-gold)]">New folder</p>
          <label className="block text-sm font-medium text-white" htmlFor={`${titleId}-name`}>Folder name
            <input id={`${titleId}-name`} ref={nameRef} name="name" required maxLength={80} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-[var(--bits-navy)]" />
          </label>
          <label className="block text-sm font-medium text-white" htmlFor={`${titleId}-description`}>Folder description
            <input id={`${titleId}-description`} name="description" maxLength={240} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 bg-white px-3 py-2 text-[var(--bits-navy)]" />
          </label>
          <label className="block text-sm font-medium text-white" htmlFor={`${titleId}-cover`}>Cover photo
            <input id={`${titleId}-cover`} name="cover" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="mt-1 block w-full rounded-lg border border-white/30 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-[var(--bits-navy)]" />
          </label>
          {error ? <p role="alert" className="text-sm text-white">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} type="submit" className="min-h-11 rounded-lg bg-[var(--bits-gold)] px-4 py-2 text-sm font-bold text-[var(--bits-navy)] disabled:opacity-60">
              {busy ? "Creating…" : "Create Folder"}
            </button>
            <button disabled={busy} type="button" className="min-h-11 rounded-lg border border-white/70 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
