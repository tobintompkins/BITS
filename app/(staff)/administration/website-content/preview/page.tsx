import Link from "next/link";

import { HomepageWelcomeCopy } from "@/components/home/homepage-welcome";
import { getHomepageWelcomePreview } from "@/server/services/homepage-welcome.service";

export default async function WebsiteContentPreviewPage() {
  const preview = await getHomepageWelcomePreview();
  if (preview.status === "SIGNED_OUT") {
    return <p className="rounded-xl bg-white p-5 text-sm text-[var(--bits-navy)]">Sign in to preview a draft.</p>;
  }
  if (preview.status === "UNAUTHORIZED" || preview.status === "NO_ORGANIZATION") {
    return (
      <p className="rounded-xl bg-white p-5 text-sm text-[var(--bits-navy)]">
        Only an active church administrator for this church can preview a draft.
      </p>
    );
  }
  if (preview.status === "UNAVAILABLE" || preview.status !== "READY") {
    return (
      <p className="rounded-xl bg-white p-5 text-sm text-[var(--bits-navy)]">
        Draft preview is not available until the homepage welcome migration has been applied.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--bits-gold-dark)]">Draft preview</p>
        <h1 className="mt-1 text-3xl font-semibold text-[var(--bits-navy)]">Homepage welcome</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--bits-muted)]">
          {preview.hasDraft
            ? `This is the saved draft for ${preview.organizationName}. Visitors cannot see it.`
            : "No draft is saved. This is the current public welcome."}
        </p>
      </header>
      <section aria-label="Homepage welcome preview" className="rounded-2xl bg-[var(--bits-navy-deep)] p-5 text-white">
        <HomepageWelcomeCopy {...preview.draft} headingLevel="h2" />
      </section>
      <Link
        href="/administration/website-content"
        className="inline-flex text-sm font-semibold text-[var(--bits-navy)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
      >
        Back to Website Content
      </Link>
    </div>
  );
}
