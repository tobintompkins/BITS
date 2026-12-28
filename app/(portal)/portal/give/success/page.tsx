import Link from "next/link";

import { recordStripeCheckout } from "@/server/services/stripe-test-giving.service";

function formatMoney(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

const focusClass =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]";

export default async function MemberGiveSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  let receipt:
    | Awaited<ReturnType<typeof recordStripeCheckout>>
    | null = null;
  let error: string | null = null;

  try {
    if (!sessionId) throw new Error("Stripe checkout reference is missing.");
    receipt = await recordStripeCheckout(sessionId);
  } catch (caught) {
    error =
      caught instanceof Error
        ? caught.message
        : "Unable to verify this Stripe checkout.";
  }

  const isTest = receipt?.donation.isTest !== false;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <section className="rounded-2xl border border-[var(--bits-border)] bg-white p-8 shadow-sm">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
          {error ? "!" : "✓"}
        </div>
        <p className="mt-4 text-center text-sm font-bold uppercase tracking-[0.18em] text-[var(--bits-gold-dark)]">
          {isTest ? "Stripe Sandbox · Member Gift" : "Member Gift"}
        </p>
        <h1 className="mt-2 text-center text-2xl font-semibold text-[var(--bits-navy)]">
          {error
            ? isTest
              ? "Test receipt unavailable"
              : "Receipt unavailable"
            : isTest
              ? "Test gift recorded"
              : "Gift recorded"}
        </h1>

        {error || !receipt ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800"
          >
            {error}
          </p>
        ) : (
          <>
            <dl className="mt-6 divide-y divide-[var(--bits-border)] rounded-xl border border-[var(--bits-border)] px-4 text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[var(--bits-muted)]">{isTest ? "Test amount" : "Amount"}</dt>
                <dd className="font-semibold">
                  {formatMoney(receipt.session.amount_total ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[var(--bits-muted)]">Fund</dt>
                <dd className="font-medium">
                  {receipt.session.metadata.fund ?? "General Offering"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[var(--bits-muted)]">Status</dt>
                <dd className="font-medium text-emerald-700">
                  {isTest ? "Test paid" : "Paid"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 rounded-xl bg-sky-50 p-3 text-xs leading-5 text-sky-900">
              {isTest
                ? "This is sandbox test data. No real money moved. The gift should appear in My Giving History when it is connected to your record."
                : "This gift should appear in My Giving History when it is connected to your record. Official totals include live donations and exclude sandbox test gifts."}
            </p>
          </>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/portal/gifts"
            className={`rounded-xl bg-[var(--bits-navy)] px-5 py-3 text-sm font-semibold text-white ${focusClass}`}
          >
            My Giving History
          </Link>
          <Link
            href="/portal/give"
            className={`rounded-xl border border-[var(--bits-border)] px-5 py-3 text-sm font-semibold text-[var(--bits-navy)] ${focusClass}`}
          >
            Give again
          </Link>
        </div>
      </section>
    </div>
  );
}
