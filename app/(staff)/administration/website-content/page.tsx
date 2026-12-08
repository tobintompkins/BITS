import Link from "next/link";

import { getHomepageWelcomeEditor } from "@/server/services/homepage-welcome.service";

import { restoreHomepageWelcomeAction } from "./actions";
import { WelcomeEditor } from "./welcome-editor";

const NOTICES: Record<string, string> = {
  draft: "Draft saved. The public homepage was not changed.",
  published: "Published. The public homepage now uses this welcome.",
  restored: "The previous published welcome is public again.",
  conflict: "Someone else saved this welcome. Review their version before saving again.",
  invalid: "That welcome was not saved. Use plain text, without HTML or script.",
  unavailable: "Website content is not available until the homepage welcome migration has been applied.",
  unauthorized: "An active church administrator for this church can edit the welcome.",
  nothing: "There is no previous published version to restore.",
};

function formatWhen(value: Date | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(value);
}

export default async function WebsiteContentPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const params = await searchParams;
  const notice = params.notice ? NOTICES[params.notice] : null;
  const editor = await getHomepageWelcomeEditor();

  if (editor.status === "SIGNED_OUT") {
    return <p className="rounded-xl bg-white p-5 text-sm text-[var(--bits-navy)]">Sign in to edit website content.</p>;
  }
  if (editor.status === "NO_ORGANIZATION") {
    return <p className="rounded-xl bg-white p-5 text-sm text-[var(--bits-navy)]">Choose your church before editing website content.</p>;
  }
  if (editor.status === "UNAUTHORIZED") {
    return (
      <p className="rounded-xl bg-white p-5 text-sm text-[var(--bits-navy)]">
        An active church administrator for this church can edit website content. Ordinary members cannot preview drafts or publish.
      </p>
    );
  }
  if (editor.status === "UNAVAILABLE") {
    return (
      <p className="rounded-xl bg-white p-5 text-sm text-[var(--bits-navy)]">
        Website content is not available until the homepage welcome migration has been applied. The public homepage keeps its current welcome.
      </p>
    );
  }

  const publishedWhen = formatWhen(editor.publishedAt);
  const previousWhen = formatWhen(editor.previousPublishedAt);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--bits-gold-dark)]">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold text-[var(--bits-navy)]">Website Content</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--bits-muted)]">
          Edit the homepage welcome for {editor.organizationName}. A draft stays private until you publish it.
          {editor.isPublicChurch
            ? " Publishing replaces the welcome on the public homepage."
            : " This church is not the public homepage, so publishing stores its welcome without changing the public site."}
        </p>
      </header>
      {notice ? (
        <p role="status" className="rounded-xl border border-[var(--bits-gold)] bg-white p-4 text-sm text-[var(--bits-navy)]">
          {notice}
        </p>
      ) : null}
      <section className="rounded-2xl border border-[var(--bits-border)] bg-white p-5" aria-label="Current public welcome">
        <h2 className="text-lg font-semibold text-[var(--bits-navy)]">Current public welcome</h2>
        <p className="mt-2 text-sm text-[var(--bits-navy)]">{editor.published.heading}</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--bits-muted)]">{editor.published.welcomeMessage}</p>
        <p className="mt-1 text-sm text-[var(--bits-muted)]">{editor.published.introduction}</p>
        <p className="mt-3 text-sm text-[var(--bits-muted)]">
          {editor.hasPublishedRecord
            ? `Published${editor.publishedByName ? ` by ${editor.publishedByName}` : ""}${publishedWhen ? ` on ${publishedWhen}` : ""}.`
            : "The current public text is the original welcome. It has not been replaced."}
        </p>
      </section>
      <WelcomeEditor draft={editor.draft} draftRevision={editor.draftRevision} />
      <p>
        <Link
          href="/administration/website-content/preview"
          className="inline-flex text-sm font-semibold text-[var(--bits-navy)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
        >
          Open the saved draft preview
        </Link>
      </p>
      <section className="rounded-2xl border border-[var(--bits-border)] bg-white p-5">
        <h2 className="text-lg font-semibold text-[var(--bits-navy)]">Previous published version</h2>
        {editor.previous ? (
          <>
            <p className="mt-2 text-sm text-[var(--bits-navy)]">{editor.previous.heading}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--bits-muted)]">{editor.previous.welcomeMessage}</p>
            <p className="mt-1 text-sm text-[var(--bits-muted)]">{editor.previous.introduction}</p>
            <p className="mt-3 text-sm text-[var(--bits-muted)]">
              {editor.previousPublishedByName || previousWhen
                ? `Published${editor.previousPublishedByName ? ` by ${editor.previousPublishedByName}` : ""}${previousWhen ? ` on ${previousWhen}` : ""}.`
                : "This is the original welcome."}
            </p>
            <form action={restoreHomepageWelcomeAction} className="mt-4">
              <input type="hidden" name="expectedRevision" value={editor.draftRevision} />
              <button
                type="submit"
                className="min-h-11 rounded-xl border border-[var(--bits-navy)] px-4 py-2 text-sm font-semibold text-[var(--bits-navy)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
              >
                Restore previous version
              </button>
            </form>
          </>
        ) : (
          <p className="mt-2 text-sm text-[var(--bits-muted)]">No previous published version yet.</p>
        )}
      </section>
      <section className="rounded-2xl border border-[var(--bits-border)] bg-white p-5">
        <h2 className="text-lg font-semibold text-[var(--bits-navy)]">Photos and slideshow</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--bits-muted)]">
          The pastor photo and church family slideshow stay on the homepage. This page does not replace those tools.
        </p>
        <Link
          href="/"
          className="mt-3 inline-flex text-sm font-semibold text-[var(--bits-navy)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
        >
          Open the homepage photo and slideshow tools
        </Link>
      </section>
    </div>
  );
}
