import { verifyPaymentHandler } from '../_shared/storeCheckoutHandlers.mjs'
import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'

Deno.serve((request) => runStoreFunction(
  request,
  ({ env, service, body }) => verifyPaymentHandler({
    request,
    body: body!,
    env,
    service: service!
  })
))
