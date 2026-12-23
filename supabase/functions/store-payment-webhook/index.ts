import {
  paymentWebhookHandler,
  processPaymentWebhookEvent
} from '../_shared/storeCheckoutHandlers.mjs'
import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'

Deno.serve((request) => runStoreFunction(
  request,
  async ({ env, service, rawBody }) => {
    const result = await paymentWebhookHandler({
      request,
      rawBody: rawBody!,
      env,
      service: service!,
      deferProcessing: true
    })
    if (result?.deferred) {
      const work = processPaymentWebhookEvent({
        event: result.event,
        eventId: result.eventId,
        processingToken: result.processingToken,
        env,
        service: service!,
      })
      const edgeRuntime = (globalThis as any).EdgeRuntime
      if (edgeRuntime?.waitUntil) {
        edgeRuntime.waitUntil(work)
      } else {
        work.catch(() => {})
      }
    }
    return result?.deferred
      ? { received: true, status: 'accepted' }
      : result
  },
  { bodyKind: 'raw', maxBytes: 256 * 1024, logClientErrorCodes: true }
))
