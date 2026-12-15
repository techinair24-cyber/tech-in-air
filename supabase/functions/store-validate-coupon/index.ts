import { validateCouponHandler } from '../_shared/storeCouponHandlers.mjs'
import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'

Deno.serve((request) => runStoreFunction(
  request,
  ({ env, service, body, authenticatedUser, request }) => validateCouponHandler({
    request,
    body: body!,
    env,
    service: service!,
    authenticatedUser
  }),
  { maxBytes: 32 * 1024 }
))
