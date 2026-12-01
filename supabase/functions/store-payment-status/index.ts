import { paymentStatusHandler } from '../_shared/storeCheckoutHandlers.mjs'
import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'

Deno.serve((request) => runStoreFunction(
  request,
  ({ env }) => paymentStatusHandler({ env }),
  { methods: ['POST'], needsDatabase: false }
))
