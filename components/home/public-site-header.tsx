import { Show, SignInButton } from "@clerk/nextjs";
import Link from "next/link";

import { AccountMenu } from "@/components/account/account-menu";
import { DisplayOptions } from "@/components/accessibility/display-options";
import { PublicSiteNav } from "@/components/home/public-site-nav";

export function PublicSiteHeader({ current }: { current: "home" | "church-family" }) {
  return (
    <header className="relative border-b-4 border-[var(--bits-gold)] bg-[var(--bits-navy)] text-white shadow-md">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex shrink-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-11 w-11 place-items-center rounded-full border-2 border-[var(--bits-gold)] text-2xl font-semibold text-[var(--bits-gold)]"
          >
            ✝
          </span>
          <span className="whitespace-nowrap text-lg font-semibold leading-tight text-white">
            First UPC of Saco
          </span>
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <PublicSiteNav current={current} />
          <DisplayOptions />
          <Show when="signed-out">
            <SignInButton mode="redirect">
              <button
                type="button"
                className="bits-button rounded-xl border border-white/30 bg-white/10 px-3 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)] sm:px-4"
              >
                Member Sign In
              </button>
            </SignInButton>
          </Show>
          <Show when="signed-in">
            <Link
              href="/portal"
              className="bits-button rounded-xl bg-[var(--bits-gold)] px-4 py-2 text-sm font-bold text-[var(--bits-navy)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Member Portal
            </Link>
            <AccountMenu />
          </Show>
        </div>
      </div>
    </header>
  );
}
