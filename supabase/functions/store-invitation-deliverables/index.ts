import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'
import { storeInvitationDeliverablesHandler } from '../_shared/storeInvitationDeliverables.mjs'

Deno.serve((request) => runStoreFunction(
  request,
  ({ authenticatedUser, body, request, service }) => storeInvitationDeliverablesHandler({
    request,
    body: body!,
    service: service!,
    authenticatedUser
  }),
  { maxBytes: 4096 }
))
