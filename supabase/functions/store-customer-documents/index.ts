import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'
import { storeCustomerDocumentsHandler } from '../_shared/storeCustomerDocuments.mjs'

Deno.serve((request) => runStoreFunction(
  request,
  ({ body, request, service }) => storeCustomerDocumentsHandler({
    request,
    body: body!,
    service: service!,
    cleanupSecret: Deno.env.get('STORE_DOCUMENT_CLEANUP_SECRET')
  }),
  { maxBytes: 16 * 1024 }
))
