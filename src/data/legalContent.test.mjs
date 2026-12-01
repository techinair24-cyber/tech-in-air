import test from 'node:test'
import assert from 'node:assert/strict'

import { legalContent } from './legalContent.js'

test('Store cancellation policy covers required non-refund rules and remedies', () => {
  const policy = legalContent.noRefundAndCancellationPolicy
  const text = [
    ...policy.introduction,
    ...policy.sections.flatMap((section) => section.paragraphs || [])
  ].join(' ')

  assert.match(text, /successfully delivered digital products and customized services are non-refundable/i)
  assert.match(text, /source code, resumes, documents, templates and other digital assets are non-refundable/i)
  assert.match(text, /change of mind, incorrect package selection or personal reason does not qualify for an automatic refund/i)
  assert.match(text, /duplicate payments will be investigated/i)
  assert.match(text, /order is not delivered/i)
  assert.match(text, /product is defective/i)
  assert.match(text, /nothing in this policy excludes or restricts consumer rights, remedies or refunds required by applicable consumer protection laws or other applicable law/i)
  assert.match(text, /tech\.in\.air24@gmail\.com/)
  assert.match(text, /\+91 83108 08011/)
})
