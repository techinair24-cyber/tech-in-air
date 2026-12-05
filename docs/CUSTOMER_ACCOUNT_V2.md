# Customer Account V2

## Architecture

- Supabase Auth provides customer identity, email verification, password reset, and OAuth.
- React uses `AuthContext` for session restoration and verified protected routes.
- Customer profile and order ownership are stored in additive Supabase tables.
- Guest order tracking remains independent and retains its secure token model.
- Authenticated checkout links verified users to orders only through the Store backend.
- Notification delivery uses a database outbox and an optional processor Edge Function.

## Database migration

Prepare and review:

- `supabase/migrations/20261203190000_customer_account_v2.sql`
- `supabase/migrations/20261205125500_customer_registration_lifecycle.sql`

Do not apply these migrations to production without staging review and a database backup.

The migration adds customer profiles, Store order ownership, claim audit, notification
preferences, outbox, delivery history, authenticated RPCs, RLS, grants and notification
triggers. Existing Store tables and guest tracking behavior are preserved.

The lifecycle migration depends on the earlier Customer Account V2 migration and the
Supabase Auth `auth.sessions` table. Release it as a coordinated backend/frontend update:
the new frontend calls registration and profile-setup RPCs introduced by this migration,
while the older deployed frontend may still call `ensure_customer_profile`, which this
migration revokes. Applying only one side can temporarily interrupt registration or
profile restoration; schedule the migration and frontend release together.

Recommended deployment sequence:

1. Confirm `20261203190000_customer_account_v2.sql` is already applied and the target
   Supabase Auth schema exposes `auth.sessions(id, user_id, created_at)`.
2. Deploy the notification processor containing the
   `account_deletion_requested` email template, if that processor is enabled.
3. Apply `20261205125500_customer_registration_lifecycle.sql`.
4. Immediately deploy the matching Customer frontend. The legacy no-argument deletion
   RPC remains available, but `ensure_customer_profile` and authenticated order linking
   are intentionally unavailable.
5. Verify registered account access, setup for incomplete profiles, secure checkout
   ownership, and guest order claiming. Do not use a deletion-request smoke test that
   would enqueue a real customer email.

## Authentication configuration

Supabase Auth requires:

1. Enable email/password provider.
2. Set the production Site URL to `https://tech-in-air.vercel.app`.
3. Add `https://tech-in-air.vercel.app/verify-email`,
   `https://tech-in-air.vercel.app/reset-password`,
   `https://tech-in-air.vercel.app/account`, and
   `https://tech-in-air.vercel.app/create-account` to the Supabase Auth redirect URL allow-list.
   Local development callbacks use the current localhost origin and must also be allow-listed.
4. Configure Supabase Auth SMTP with the existing Gmail sender
   `tech.in.air24@gmail.com`. This SMTP setting is for Supabase Auth messages such as
   verification and password recovery; Store notification delivery uses Gmail API below.

Google sign-in is intentionally disabled unless this frontend variable is exactly `true`:

- `VITE_SUPABASE_GOOGLE_AUTH_ENABLED=true`

Google also requires Supabase provider credentials, authorized redirect URLs and the
Google OAuth consent screen. Those external values are not represented in this repository.
When Google sign-in is enabled, Google OAuth can create an Auth identity even when a
user starts from Login. That identity is not a customer account: it cannot access
protected customer routes, claim or link orders, create a customer profile, or enqueue
the welcome notification until the explicit registration RPC succeeds. A user who
chooses Google from Create Account must accept the Terms and Privacy Policy before
starting OAuth and confirm them again while completing registration after returning.
The database records acceptance timestamps and validates the verified identity,
required name and phone, and both acceptance values. Existing customer profiles are
preserved; Google profiles created by the earlier flow may be asked to complete any
missing profile or policy information.

The registration lifecycle migration revokes authenticated use of the legacy
`ensure_customer_profile` RPC. Do not release the matching frontend before the
migration has been reviewed and applied to the intended Supabase project. OAuth identity
creation itself is controlled by Supabase and cannot be prevented by this frontend;
incomplete identities remain unregistered and restricted.
Protected customer RPCs require a verified account with a non-placeholder name, valid
phone, and both policy timestamps. Existing profiles missing any required item must
complete profile setup before protected customer data is available; their historical
orders are retained.

## Required frontend variables

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_SUPABASE_GOOGLE_AUTH_ENABLED` (set to `true` in the Vercel Production environment to enable Google; default to `false` elsewhere)

Never place the Supabase service-role key or provider secrets in Vite variables.

## Store email notifications

- `GMAIL_CLIENT_ID`
- `GMAIL_CLIENT_SECRET`
- `GMAIL_REFRESH_TOKEN`
- `GMAIL_SENDER_EMAIL` (use `tech.in.air24@gmail.com`)
- `STORE_EMAIL_NOTIFICATIONS_ENABLED`

Supabase's [hosted Edge Function limits](https://supabase.com/docs/guides/functions/limits#other-limits-restrictions)
block outbound ports 25 and 587, the usual SMTP submission ports. The SMTP server setting
in Supabase Auth is for Auth-generated messages; it does not provide an SMTP connection
for Edge Functions. The Store processor deliberately uses the documented
[Gmail HTTPS send API](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send)
with OAuth 2.0 refresh-token authentication and the
`https://www.googleapis.com/auth/gmail.send` scope. It sends multipart plain-text and
responsive HTML messages from the configured Gmail account. No OAuth credential is
included in frontend code or notification records.

Use the existing Google Cloud project and Gmail account; enable the Gmail API, configure
an OAuth client and consent screen, authorize the sender account for the `gmail.send`
scope, and securely issue an offline refresh token. Keep the OAuth client secret and
refresh token in Supabase Edge Function secrets only. Configure the sender address as a
backend secret as well. If the OAuth consent screen remains in Testing, Google can expire
refresh tokens after seven days; move the consent screen to an appropriate production
publishing state before relying on automatic delivery.

Email remains disabled until `STORE_EMAIL_NOTIFICATIONS_ENABLED=true` and all Gmail
secrets are present. The outbox processor records provider success/failure, message IDs,
history and bounded retry state. Delivery failures are handled independently of checkout,
payment and order status transitions. No real customer email is sent during development.

## WhatsApp variables

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_API_VERSION`
- `STORE_WHATSAPP_NOTIFICATIONS_ENABLED`

Meta/WhatsApp Cloud API credentials, approved template names, template languages,
business verification and opt-in records are external requirements. The processor
uses approved-template placeholders; it does not provide unofficial browser or
WhatsApp automation. WhatsApp sending remains disabled until explicitly configured.

## Notification processor

Deploying the processor function is optional until credentials exist.

It requires:

- `STORE_NOTIFICATION_PROCESSOR_SECRET`
- one or both provider enablement variables
- Gmail API credentials above when email notifications are enabled
- WhatsApp credentials below when WhatsApp notifications are enabled

Invoke only through a private scheduled or authorized server mechanism:

`X-Store-Notification-Secret: <STORE_NOTIFICATION_PROCESSOR_SECRET>`

The processor uses outbox idempotency keys and bounded retries. It covers welcome after
explicit verified customer registration; account deletion request acknowledgement;
order confirmation; successful/failed payments;
requirements received; accepted, in-progress, ready, delivered, completed and cancelled
orders; and processed refunds. Payment success/failure and fulfillment state are
independent of email/WhatsApp delivery. A claimed item whose `updated_at` has been
unchanged for 15 minutes is treated as abandoned, returned to retry (or marked failed
after the attempt limit), and recorded in delivery history. The claim update is
conditional on the row still being pending, preventing simultaneous workers from
dispatching the same queued row.

The function keeps Supabase's gateway JWT verification enabled and additionally requires
`X-Store-Notification-Secret`. The scheduled caller must send both a valid Supabase
JWT and this high-entropy secret over HTTPS; keep the secret only in Edge Function
secrets and the scheduler's protected secret store.

## Backend RPCs

- `complete_customer_registration`
- `complete_customer_profile_setup`
- `get_customer_profile`
- `update_customer_profile`
- `link_store_order_to_verified_customer_service` (service-role only; Store checkout)
- `claim_store_order`
- `get_customer_dashboard`
- `get_customer_orders`
- `get_customer_order_detail`
- `get_customer_receipt`
- `request_customer_account_deletion`

`ensure_customer_profile` is retained only for migration compatibility and revoked from
public and authenticated callers. The legacy authenticated
`link_store_order_to_verified_customer` RPC is also revoked; only trusted Store checkout
may use the service-role link RPC. Guest order claims still require the order number and
secure access token.

Account deletion requires a Supabase `session_id` whose server-side `auth.sessions.created_at`
is within 15 minutes. This uses the verified session creation time, not the access-token
issue/refresh time, and works for password and Google sign-ins. It records a pending
request and optional reason without deleting profiles or historical order/payment
records. A staff-reviewed deletion and Admin-side approval workflow remain a separate
operational requirement; this Customer project does not implement Admin controls.

Admin compatibility should use separate, authenticated Admin RPCs. Customer profile
and ownership tables must remain protected from direct public access.

## Security and rollback

- Customer routes require a valid Supabase session and verified email where configured.
- Customer RPCs require a complete, verified, non-deleted profile; direct profile writes
  remain unavailable to authenticated clients.
- Checkout ownership is assigned only by the service-role Store flow; guest claims still
  require the order number and secure access token.
- Order claims require the existing order number plus the existing secure access token.
- Receipt data is returned only to the owning verified customer.
- Deletion requests preserve order, payment and refund records.
- Notification payloads contain no provider credentials or raw tracking tokens.
- Rollback removes only the account tables/RPCs/triggers after confirming no active
  account feature depends on them. Do not remove or alter historical Store records.
