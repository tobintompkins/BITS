"use client";

import { useState } from "react";

import { HomepageWelcomeCopy } from "@/components/home/homepage-welcome";
import type { HomepageWelcomeText } from "@/lib/church/homepage-welcome";

import { saveHomepageWelcomeAction } from "./actions";

const fieldClass =
  "mt-1 w-full rounded-xl border border-[var(--bits-border)] bg-white px-3 py-2 text-sm text-[var(--bits-navy)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]";

export function WelcomeEditor({
  draft,
  draftRevision,
}: {
  draft: HomepageWelcomeText;
  draftRevision: number;
}) {
  const [heading, setHeading] = useState(draft.heading);
  const [welcomeMessage, setWelcomeMessage] = useState(draft.welcomeMessage);
  const [introduction, setIntroduction] = useState(draft.introduction);
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <form action={saveHomepageWelcomeAction} className="space-y-4 rounded-2xl border border-[var(--bits-border)] bg-white p-5">
      <input type="hidden" name="expectedRevision" value={draftRevision} />
      <div>
        <label htmlFor="welcome-heading" className="text-sm font-semibold text-[var(--bits-navy)]">
          Welcome heading
        </label>
        <input
          id="welcome-heading"
          name="heading"
          value={heading}
          onChange={(event) => setHeading(event.target.value)}
          maxLength={80}
          required
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="welcome-message" className="text-sm font-semibold text-[var(--bits-navy)]">
          Welcome message
        </label>
        <textarea
          id="welcome-message"
          name="welcomeMessage"
          value={welcomeMessage}
          onChange={(event) => setWelcomeMessage(event.target.value)}
          maxLength={180}
          required
          rows={3}
          aria-describedby="welcome-message-help"
          className={fieldClass}
        />
        <p id="welcome-message-help" className="mt-1 text-xs leading-5 text-[var(--bits-muted)]">
          Use a second line for the rest of the message. Plain text only.
        </p>
      </div>
      <div>
        <label htmlFor="welcome-introduction" className="text-sm font-semibold text-[var(--bits-navy)]">
          Introductory text
        </label>
        <textarea
          id="welcome-introduction"
          name="introduction"
          value={introduction}
          onChange={(event) => setIntroduction(event.target.value)}
          maxLength={240}
          required
          rows={3}
          className={fieldClass}
        />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button
          type="submit"
          name="intent"
          value="draft"
          className="min-h-11 rounded-xl border border-[var(--bits-navy)] px-4 py-2 text-sm font-semibold text-[var(--bits-navy)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
        >
          Save Draft
        </button>
        <button
          type="button"
          aria-expanded={previewOpen}
          aria-controls="welcome-preview"
          onClick={() => setPreviewOpen((open) => !open)}
          className="min-h-11 rounded-xl border border-[var(--bits-navy)] px-4 py-2 text-sm font-semibold text-[var(--bits-navy)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
        >
          Preview
        </button>
        <button
          type="submit"
          name="intent"
          value="publish"
          className="min-h-11 rounded-xl bg-[var(--bits-navy)] px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
        >
          Publish
        </button>
      </div>
      <section
        id="welcome-preview"
        hidden={!previewOpen}
        aria-label="Homepage welcome preview"
        className="rounded-2xl bg-[var(--bits-navy-deep)] p-5 text-white"
      >
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--bits-gold)]">
          Draft preview
        </p>
        <HomepageWelcomeCopy
          heading={heading}
          welcomeMessage={welcomeMessage}
          introduction={introduction}
          headingLevel="h2"
        />
        <p className="mt-4 text-sm text-white/80">
          Visitors cannot see this preview. Save a draft or publish before leaving this page.
        </p>
      </section>
    </form>
  );
}
