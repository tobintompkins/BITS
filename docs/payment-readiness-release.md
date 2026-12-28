# BITS payment-readiness release

Isolated branch: `payment-readiness-ee2104d`  
Base commit: `ee2104ddcf9ee61faa78ad7746604abfe676a43f`  
Worktree: `/Users/tobytompkins/Documents/BITS-payment-readiness`

This release prepares live Stripe compatibility and refund/dispute
reconciliation. It does **not** enable live payments, change Clerk, deploy,
push, or modify the hosted database.

## What changed

- Sandbox remains the default (`BITS_STRIPE_MODE` unset or `test`).
- Live mode requires all of: `BITS_STRIPE_MODE=live`, `BITS_STRIPE_ALLOW_LIVE=1`,
  and `STRIPE_SECRET_KEY` starting with `sk_live_`.
- Test mode accepts only `sk_test_`. Mixed credentials fail closed.
- Checkout metadata is `BITS_TEST` or `BITS_LIVE` to match the configured mode.
- Session IDs must be `cs_test_…` or `cs_live_…` to match the configured mode.
- Webhook signatures are still verified on the raw body before processing.
- Live webhook events are recorded only when live runtime is fully configured.
- Test gifts stay `isTest: true`. Live gifts are `isTest: false`.
- Official contribution reports default to `isTest: false`, so historical
  sandbox gifts stay out of real totals.
- Failed, expired, and unpaid payments are not recorded as donations.
- Duplicate Stripe event IDs and checkout session IDs remain unique.
- Homepage placeholder wording about future giving/forms was replaced.
- Refunds and disputes are stored in `StripePaymentAdjustment`, separate from
  the original donation amount.
- Official reports, statements, receipts, and member totals use net amounts
  after succeeded refunds, lost disputes, and open disputes.
- Contribution reports show refund and dispute status for administrators.

## Refund and dispute handling

Webhook events processed after signature verification:

- `refund.created`, `refund.updated`
- `charge.refunded` when refund objects are present
- `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`

Matching uses `stripePaymentIntentId`. Duplicate prevention uses the unique
Stripe event ID and the unique refund/dispute object ID. If the donation is
not recorded yet, or the adjustment table is missing, the webhook fails so
Stripe can retry.

Official totals:

- succeeded refunds reduce the gift
- a full refund or lost dispute is excluded from official totals
- an open dispute is held out of official statements until won or lost
- a won dispute restores the gift

## Homepage-welcome migration plan

Deployed commit `ee2104d` already contains
`prisma/migrations/20261126190000_add_homepage_welcome/migration.sql`.
The hosted TEST database previously had 61 applied migrations and no
`homepage_welcomes` table. Website Content editing fails closed until that
table exists. The public homepage falls back to default welcome copy.

Safe apply, only after separate approval:

1. Take a fresh encrypted dump of `bits-test-db` and confirm decode.
2. Read `_prisma_migrations` and confirm `20261126190000_add_homepage_welcome`
   is absent and `homepage_welcomes` does not exist.
3. Confirm later applied migrations, if any, and do not invent a new SQL file.
4. Apply only that existing migration with `prisma migrate deploy` against the
   approved hosted database.
5. Confirm the table exists, the public homepage still loads, and Website
   Content opens for an `ORG_ADMIN`.
6. Do not apply untracked `migration 2.sql` or `migration 3.sql` copies.

## Refund/dispute migration plan

This branch adds
`prisma/migrations/20261228150000_add_stripe_payment_adjustments/migration.sql`.
It has **not** been applied to the hosted database.

If this code is deployed before that migration:

- contribution reports and statements treat a missing adjustment table as no
  adjustments, so current totals stay available
- refund and dispute webhooks fail closed and Stripe retries until the table
  exists

Safe apply, only after separate approval:

1. Take a fresh encrypted dump of `bits-test-db` and confirm decode.
2. Confirm `stripe_payment_adjustments` does not already exist.
3. Apply `prisma migrate deploy` for this branch only.
4. Confirm the table, unique `stripeObjectId`, and donation foreign key.
5. Replay a sandbox refund in Stripe test mode and confirm one adjustment row.

The migration was rehearsed locally against a restored copy of the
2026-12-28 dump in database `bits_payment_readiness_restore_20261228`.
Local working `bits` was not overwritten. Hosted `bits-test-db` was not
modified.

## Database backup

Verified dump from earlier recovery work:

- Path: `/Users/tobytompkins/Documents/Source code/BITS/e2e/.local/backups/domain-recovery-20261228/bits-test-db-20261228T1839Z.dump`
- SHA-256: `be391047bc108f51f6fb3176ca94641063ace986708b917f55c0c1d4cf957825`
- Decode: `pg_restore --list` succeeded
- Daily encrypted dumps of `bits-test-db` to `bits-independent-backups`
  succeeded through 2026-12-28
- PITR is currently disabled

Before any approved hosted migration or deploy that writes schema, take a
fresh dump and confirm the hash and decode.

## Restore rehearsal

Completed locally, without touching hosted `bits-test-db` or local working
`bits`:

1. Confirmed dump SHA-256 and `pg_restore --list`.
2. Restored into new database `bits_payment_readiness_restore_20261228`.
3. Counted 1 organization, 2 user accounts, 1 donation, 1 webhook event,
   61 migrations, no `homepage_welcomes`, no `stripe_payment_adjustments`.
4. Applied the new adjustment migration on that rehearsal database only.
5. Confirmed the new table and unique indexes, with 0 adjustment rows.
6. Confirmed local working `bits` still had its own donation count.

A hosted restore into a new Railway recovery database is still required
before live donations. Do not restore over `bits-test-db` in place.

## Secure rollback procedure

If a later approved deploy of this branch causes a problem:

1. Keep live Stripe disabled. Restore `BITS_STRIPE_MODE=test` and the previous
   `sk_test_` key if they were changed.
2. Redeploy the previous known-good image for commit `ee2104d`
   (`908d53ea-a484-4f1e-8780-137b085a928a` at the time of the readiness audit),
   without `--from-source` of unfinished local files.
3. Leave `APP_BASE_URL=https://firstsacoupc.org` and the custom domain attached
   to TEST `bits:8080`.
4. Do not restore the database unless donation or church records were damaged.
   If a restore is required, restore a verified dump into a new recovery
   database, never over local working `bits` or in-place over hosted data.
5. If the adjustment migration was applied and must be reversed, restore the
   pre-migration dump into a new recovery database. Do not drop donation rows.
6. Confirm `/`, `/give`, `/sign-in`, and unsigned webhook 400 responses.

## Controlled sandbox deployment, waiting for approval

Do not deploy until approved. When approved:

1. Review this isolated branch only. Do not include unfinished blueprint files.
2. Keep TEST on sandbox: leave `BITS_STRIPE_MODE` unset or `test`, keep
   `sk_test_`, and leave `BITS_STRIPE_ALLOW_LIVE` unset.
3. Do not change Clerk.
4. Do not apply hosted migrations until separately approved.
5. Deploy the isolated release to TEST `bits` only.
6. Confirm `/`, `/give`, `/sign-in`, unsigned `/reports` redirect, and unsigned
   webhook 400.
7. Then run the hosted sandbox plan below.

## Controlled hosted sandbox testing plan, waiting for approval

These steps write hosted TEST records and must not run until approved.

1. Confirm the deployed site is still sandbox and `APP_BASE_URL` is the custom
   domain.
2. Guest `/give` successful sandbox checkout with a Stripe test card.
3. Cancel from Stripe Checkout and confirm `/give?cancelled=1`.
4. Use a decline test card and confirm no donation row is created.
5. Confirm the Dashboard or CLI webhook records one `PROCESSED`
   `checkout.session.completed` event.
6. Replay the same event and confirm no second donation.
7. Open `/give/success?session_id=…` and confirm one receipt / one BITS record.
8. Confirm contribution reports exclude the new test gift unless
   `includeTest=1`.
9. After the adjustment migration is approved and applied, refund the sandbox
   gift in Stripe test mode and confirm one refund adjustment, a Refunded
   report status, and exclusion from official totals.
10. Replay the refund event and confirm no second adjustment row.
11. Sign in as Pastor Jeff and confirm reports and giving screens.
12. Confirm unsigned `/reports`, `/dashboard`, and `/portal` still redirect to
    sign-in.
13. Do not use live cards, live keys, or live webhooks in this plan.

## Remaining blockers to accepting real donations

- Live Stripe is still disabled by default and must stay that way until a
  separate live-mode approval.
- Hosted sandbox deploy, migration apply, and sandbox checkout/refund tests
  have not been run.
- Clerk is still in Development (`pk_test_` / `sk_test_`). Production Clerk
  and account re-link are not done.
- Production Railway BITS service is still unconfigured.
- Church live Stripe credentials, live webhook endpoint, and live refund /
  dispute event subscriptions are not in place.
- Hosted restore into a new Railway recovery database has not been rehearsed.
- PITR remains disabled.
- `homepage_welcomes` is still missing on the restored hosted dump.
- Statement PDF bucket was empty at the last inventory.
- BITS-initiated refunds from the staff UI are not part of this release;
  refunds are recorded from verified Stripe webhooks.

## Production requirements, not yet applied

### Church Stripe live credentials

- Church Stripe account live charges enabled.
- `STRIPE_SECRET_KEY=sk_live_…` only in the approved production environment.
- Keep TEST on `sk_test_`.
- `BITS_STRIPE_MODE=live` and `BITS_STRIPE_ALLOW_LIVE=1` only after approval.
- `APP_BASE_URL=https://firstsacoupc.org`
- `BITS_PUBLIC_ORGANIZATION_SLUG=first-upc-of-saco`

### Live webhook

- Dashboard endpoint: `https://firstsacoupc.org/api/stripe/webhook`
- Events: `checkout.session.completed`, `refund.created`, `refund.updated`,
  `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`,
  `charge.dispute.closed`.
- Failed/expired checkout and `payment_intent.payment_failed` remain ignored.
- `STRIPE_WEBHOOK_SECRET` must be the Dashboard endpoint `whsec_`, not the
  Stripe CLI secret.
- Live and test endpoints must not share secrets.

### Production Clerk and existing accounts

- Create a Clerk production instance for `firstsacoupc.org`.
- Set `pk_live_` / `sk_live_` only after approval.
- Keep sign-in `/sign-in` and sign-up `/sign-up`.
- Existing BITS accounts, including Pastor Jeff Legere (`ORG_ADMIN`), must be
  migrated or re-linked. Do not create a duplicate pastor account.
- Do not send invitations as part of this payment release.
