"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

const links = [
  { href: "/", label: "Home", id: "home" },
  { href: "/church-family", label: "Church Family", id: "church-family" },
] as const;

export function PublicSiteNav({ current }: { current: "home" | "church-family" }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function itemClass(active: boolean) {
    return `flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)] ${
      active ? "text-[var(--bits-gold-on-navy)]" : "text-white hover:bg-white/10"
    }`;
  }

  function menuLinks() {
    return links.map((link) => (
      <Link
        key={link.id}
        href={link.href}
        aria-current={link.id === current ? "page" : undefined}
        className={itemClass(link.id === current)}
        onClick={() => setOpen(false)}
      >
        {link.label}
      </Link>
    ));
  }

  return (
    <>
      <nav className="hidden items-center gap-1 md:flex" aria-label="Public">
        {menuLinks()}
      </nav>
      <button
        ref={buttonRef}
        type="button"
        className="min-h-11 rounded-xl border border-white/30 px-3 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)] md:hidden"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((currentOpen) => !currentOpen)}
      >
        {open ? "Close" : "Menu"}
      </button>
      {open ? (
        <nav
          ref={panelRef}
          id={menuId}
          aria-label="Public"
          className="absolute inset-x-0 top-full z-20 border-t border-white/15 bg-[var(--bits-navy)] px-4 py-3 shadow-lg md:hidden"
        >
          <div className="mx-auto flex w-full max-w-7xl flex-col">{menuLinks()}</div>
        </nav>
      ) : null}
    </>
  );
}
