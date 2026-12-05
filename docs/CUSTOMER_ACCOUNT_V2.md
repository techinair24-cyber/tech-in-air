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

`supabase/migrations/20261203190000_customer_account_v2.sql`

Do not apply this migration to production without staging review and a database backup.

The migration adds customer profiles, Store order ownership, claim audit, notification
preferences, outbox, delivery history, authenticated RPCs, RLS, grants and notification
triggers. Existing Store tables and guest tracking behavior are preserved.

## Authentication configuration

Supabase Auth requires:

1. Enable email/password provider.
2. Set the production Site URL to `https://tech-in-air.vercel.app`.
3. Add `https://tech-in-air.vercel.app/verify-email`,
   `https://tech-in-air.vercel.app/reset-password`, and
   `https://tech-in-air.vercel.app/account` to the Supabase Auth redirect URL allow-list.
   Local development callbacks use the current localhost origin and must also be allow-listed.
4. Configure Supabase Auth SMTP with the existing Gmail sender
   `tech.in.air24@gmail.com`. This SMTP setting is for Supabase Auth messages such as
   verification and password recovery; Store notification delivery uses Gmail API below.

Google sign-in is intentionally disabled unless this frontend variable is exactly `true`:

- `VITE_SUPABASE_GOOGLE_AUTH_ENABLED=true`

Google also requires Supabase provider credentials, authorized redirect URLs and the
Google OAuth consent screen. Those external values are not represented in this repository.
When Google sign-in is enabled, verified Google users must complete a valid customer
name, mobile number, Terms acceptance and Privacy Policy acceptance before customer
account routes are available. Policy acceptance is stored in the signed-in user's
Supabase Auth user metadata; customer profile and order data continue to use the
existing authenticated RPCs and ownership checks.

## Required frontend variables

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_SUPABASE_GOOGLE_AUTH_ENABLED=false`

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
verified account initialization; order confirmation; successful/failed payments;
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

- `ensure_customer_profile`
- `get_customer_profile`
- `update_customer_profile`
- `link_store_order_to_verified_customer`
- `claim_store_order`
- `get_customer_dashboard`
- `get_customer_orders`
- `get_customer_order_detail`
- `get_customer_receipt`
- `request_customer_account_deletion`

Admin compatibility should use separate, authenticated Admin RPCs. Customer profile
and ownership tables must remain protected from direct public access.

## Security and rollback

- Customer routes require a valid Supabase session and verified email where configured.
- RPC ownership checks use `auth.uid()`; frontend customer IDs are not trusted.
- Order claims require the existing order number plus the existing secure access token.
- Receipt data is returned only to the owning verified customer.
- Deletion requests preserve order, payment and refund records.
- Notification payloads contain no provider credentials or raw tracking tokens.
- Rollback removes only the account tables/RPCs/triggers after confirming no active
  account feature depends on them. Do not remove or alter historical Store records.
