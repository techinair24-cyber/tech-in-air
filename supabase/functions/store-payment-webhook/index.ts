import { paymentWebhookHandler } from '../_shared/storeCheckoutHandlers.mjs'
import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'

Deno.serve((request) => runStoreFunction(
  request,
  ({ env, service, rawBody }) => paymentWebhookHandler({
    request,
    rawBody: rawBody!,
    env,
    service: service!
  }),
  { bodyKind: 'raw', maxBytes: 256 * 1024, logClientErrorCodes: true }
))
