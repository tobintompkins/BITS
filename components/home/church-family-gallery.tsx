"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import { DISPLAY_PREFERENCES_CHANGE_EVENT } from "@/lib/accessibility/display-preferences";

export type ChurchFamilyGalleryPhoto = {
  src: string;
  alt: string;
};

function prefersReducedMotion() {
  return document.documentElement.getAttribute("data-bits-reduce-motion") === "true"
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ChurchFamilyGallery({ photos }: { photos: ChurchFamilyGalleryPhoto[] }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const count = photos.length;
  const active = photos[index] ?? photos[0];

  useEffect(() => {
    const sync = () => setReducedMotion(prefersReducedMotion());
    sync();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    media.addEventListener("change", sync);
    window.addEventListener(DISPLAY_PREFERENCES_CHANGE_EVENT, sync);
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener(DISPLAY_PREFERENCES_CHANGE_EVENT, sync);
    };
  }, []);

  function show(next: number) {
    if (count < 1) return;
    setIndex((next + count) % count);
  }

  function closeViewer() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setIndex((current) => (current - 1 + count) % count);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setIndex((current) => (current + 1) % count);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, count]);

  if (!active) return null;

  return (
    <>
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo, photoIndex) => (
          <li key={photo.src} className="overflow-hidden rounded-2xl border border-[var(--bits-border)] bg-white shadow-sm">
            <button
              type="button"
              className="block w-full text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
              aria-label={`Open photo: ${photo.alt}`}
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setIndex(photoIndex);
                setOpen(true);
              }}
            >
              <span className="relative block aspect-[16/9] w-full overflow-hidden bg-[var(--bits-navy)]">
                <Image
                  src={photo.src}
                  alt=""
                  fill
                  unoptimized={photo.src.startsWith("/api/homepage-slideshow")}
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="object-cover"
                />
              </span>
            </button>
            <p className="px-4 py-3 text-sm leading-6 text-[var(--bits-navy)]">{photo.alt}</p>
          </li>
        ))}
      </ul>
      {open ? (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeViewer();
          }}
        >
          <div className={`flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col ${reducedMotion ? "" : "transition-opacity duration-200"}`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p id={titleId} className="text-sm font-semibold text-[var(--bits-gold)]">
                Our Church Family
              </p>
              <button
                ref={closeRef}
                type="button"
                className="min-h-11 rounded-lg border border-white/70 bg-white px-4 text-sm font-semibold text-[var(--bits-navy)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
                onClick={closeViewer}
              >
                Close
              </button>
            </div>
            <div className="relative aspect-[16/9] w-full max-h-[calc(100dvh-12rem)] overflow-hidden rounded-2xl bg-[var(--bits-navy)]">
              <Image
                src={active.src}
                alt={active.alt}
                fill
                unoptimized={active.src.startsWith("/api/homepage-slideshow")}
                sizes="(min-width: 1024px) 64rem, 100vw"
                className="object-contain"
              />
            </div>
            <p id={descriptionId} className="mt-3 text-sm text-white">
              {active.alt}
            </p>
            <p className="sr-only" aria-live="polite">
              {`Photo ${index + 1} of ${count}: ${active.alt}`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-lg border border-white/70 px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)] disabled:opacity-40"
                aria-label="Previous church family photo"
                disabled={count < 2}
                onClick={() => show(index - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="min-h-11 rounded-lg border border-white/70 px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)] disabled:opacity-40"
                aria-label="Next church family photo"
                disabled={count < 2}
                onClick={() => show(index + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
