import { orderStatusHandler } from '../_shared/storeCheckoutHandlers.mjs'
import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'

Deno.serve((request) => runStoreFunction(
  request,
  ({ env, service, body }) => orderStatusHandler({
    request,
    body: body!,
    env,
    service: service!
  })
))
