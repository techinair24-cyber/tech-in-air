-- OWNER REVIEW ONLY.
-- Run only on an isolated staging database after the owner-review migration
-- and original Store schema have been reviewed. Never run against production.
-- Uses mock provider IDs only; performs no network calls or live payments.
-- All test rows are rolled back at the end.
-- Separately test simultaneous prepare_store_payment_attempt calls from two
-- staging sessions against the same order; this script checks sequential reuse
-- and stale-attempt recovery, not concurrent scheduling.

BEGIN;
SET LOCAL ROLE service_role;

DO $verification$
DECLARE
  v_idempotency_hash text := md5('store-checkout-verification-idempotency')
    || md5('store-checkout-verification-idempotency');
  v_access_token_hash text := md5('store-checkout-verification-access')
    || md5('store-checkout-verification-access');
  v_request_hash text := md5('store-checkout-verification-request')
    || md5('store-checkout-verification-request');
  v_event_token uuid;
  v_claim jsonb;
  v_create_result jsonb;
  v_duplicate_result jsonb;
  v_invalid_result jsonb;
  v_attempt jsonb;
  v_repeated_attempt jsonb;
  v_authorized jsonb;
  v_capture jsonb;
  v_duplicate_capture jsonb;
  v_refund jsonb;
  v_status_result jsonb;
  v_order_id uuid;
  v_order_payment_status text;
  v_order_status text;
  v_reconciliation_required boolean;
  v_failure_recorded boolean;
  v_rejected boolean;
  v_fulfilment_blocked boolean := false;
  v_transition_succeeded boolean := false;
  v_fulfilment_status text;
  v_message text;
  v_missing text;
  v_rows integer;
BEGIN
  SELECT string_agg(expected.table_name || '.' || expected.column_name, ', ')
  INTO v_missing
  FROM (VALUES
    ('store_orders', 'id'),
    ('store_orders', 'order_number'),
    ('store_orders', 'payment_status'),
    ('store_orders', 'payment_reconciliation_required'),
    ('store_orders', 'order_status'),
    ('store_orders', 'total_paise'),
    ('store_orders', 'paid_at'),
    ('store_orders', 'customer_name'),
    ('store_orders', 'customer_email'),
    ('store_orders', 'customer_phone'),
    ('store_orders', 'customer_whatsapp'),
    ('store_orders', 'delivery_method'),
    ('store_orders', 'customer_requirements'),
    ('store_orders', 'currency'),
    ('store_orders', 'subtotal_paise'),
    ('store_orders', 'discount_paise'),
    ('store_orders', 'tax_paise'),
    ('store_orders', 'pricing_version'),
    ('store_orders', 'created_at'),
    ('store_order_items', 'order_id'),
    ('store_order_items', 'id'),
    ('store_order_items', 'product_id'),
    ('store_order_items', 'product_slug'),
    ('store_order_items', 'product_name'),
    ('store_order_items', 'category_id'),
    ('store_order_items', 'configuration'),
    ('store_order_items', 'selected_addons'),
    ('store_order_items', 'pricing_breakdown'),
    ('store_order_items', 'delivery_speed'),
    ('store_order_items', 'quantity'),
    ('store_order_items', 'unit_price_paise'),
    ('store_order_items', 'total_price_paise'),
    ('store_order_items', 'created_at'),
    ('store_payments', 'id'),
    ('store_payments', 'order_id'),
    ('store_payments', 'payment_attempt_id'),
    ('store_payments', 'provider'),
    ('store_payments', 'razorpay_order_id'),
    ('store_payments', 'razorpay_payment_id'),
    ('store_payments', 'amount_paise'),
    ('store_payments', 'currency'),
    ('store_payments', 'payment_status'),
    ('store_payments', 'refunded_amount_paise'),
    ('store_payments', 'signature_verified'),
    ('store_payments', 'verified_at'),
    ('store_payments', 'payment_method'),
    ('store_payments', 'created_at'),
    ('store_webhook_events', 'id'),
    ('store_webhook_events', 'provider'),
    ('store_webhook_events', 'provider_event_id'),
    ('store_webhook_events', 'event_type'),
    ('store_webhook_events', 'processing_status'),
    ('store_webhook_events', 'received_at'),
    ('store_webhook_events', 'processed_at'),
    ('store_order_events', 'order_id'),
    ('store_order_events', 'event_type'),
    ('store_order_events', 'previous_status'),
    ('store_order_events', 'new_status'),
    ('store_order_events', 'event_message'),
    ('store_order_events', 'actor_type')
  ) AS expected(table_name, column_name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS actual
    WHERE actual.table_schema = 'public'
      AND actual.table_name = expected.table_name
      AND actual.column_name = expected.column_name
  );
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Store schema preflight is missing columns: %', v_missing;
  END IF;

  IF to_regprocedure(
    'public.create_store_order_atomic(text,text,text,text,text,text,text,text,text,jsonb,jsonb,text,bigint,bigint,bigint,bigint)'
  ) IS NULL
    OR to_regprocedure('public.store_set_updated_at()') IS NULL
    OR to_regprocedure('public.prepare_store_payment_attempt(text,text,text)') IS NULL
    OR to_regprocedure('public.attach_store_razorpay_order(uuid,text)') IS NULL
    OR to_regprocedure('public.record_store_payment_authorized(text,text,bigint,text,text)') IS NULL
    OR to_regprocedure('public.record_store_payment_failed(text,text,bigint,text)') IS NULL
    OR to_regprocedure('public.confirm_store_payment_atomic(text,text,bigint,text,text)') IS NULL
    OR to_regprocedure('public.claim_store_webhook_event(text,text)') IS NULL
    OR to_regprocedure('public.finish_store_webhook_event(text,uuid,text)') IS NULL
    OR to_regprocedure('public.apply_store_refund_atomic(text,text,bigint)') IS NULL
    OR to_regprocedure('public.record_store_refund_failed(text,text,bigint)') IS NULL
  THEN
    RAISE EXCEPTION 'Store checkout RPC signature preflight failed.';
  END IF;

  IF to_regclass('public.store_payments_razorpay_order_id_unique') IS NULL
    OR to_regclass('public.store_payment_attempts_order_id_idx') IS NULL
    OR to_regclass('public.store_payment_transactions_payment_id_idx') IS NULL
    OR to_regclass('public.store_refunds_payment_id_idx') IS NULL
    OR NOT EXISTS (
      SELECT 1
      FROM pg_constraint AS constraint_row
      WHERE constraint_row.conrelid = 'public.store_webhook_events'::regclass
        AND constraint_row.contype = 'u'
        AND (
          SELECT array_agg(attribute.attname::text ORDER BY key_column.ordinality)
          FROM unnest(constraint_row.conkey) WITH ORDINALITY
            AS key_column(attnum, ordinality)
          JOIN pg_attribute AS attribute
            ON attribute.attrelid = constraint_row.conrelid
            AND attribute.attnum = key_column.attnum
        ) = ARRAY['provider', 'provider_event_id']::text[]
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'public.store_order_items'::regclass
        AND tgname = 'store_order_items_atomic_insert_only'
        AND tgenabled <> 'D'
        AND NOT tgisinternal
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'public.store_order_items'::regclass
        AND tgname = 'store_order_items_snapshot_immutable'
        AND tgenabled <> 'D'
        AND NOT tgisinternal
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'public.store_orders'::regclass
        AND tgname = 'store_orders_refund_fulfilment_guard'
        AND tgenabled <> 'D'
        AND NOT tgisinternal
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.store_payments'::regclass
        AND conname = 'store_payments_payment_attempt_id_key'
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.store_refunds'::regclass
        AND conname = 'store_refunds_payment_transaction_id_fkey'
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'public.store_payment_attempts'::regclass
        AND tgname = 'store_payment_attempts_updated_at'
        AND tgenabled <> 'D'
        AND NOT tgisinternal
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'public.store_payment_transactions'::regclass
        AND tgname = 'store_payment_transactions_updated_at'
        AND tgenabled <> 'D'
        AND NOT tgisinternal
    )
  THEN
    RAISE EXCEPTION 'Store checkout index, trigger, or constraint preflight failed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_proc AS proc
    WHERE proc.pronamespace = 'public'::regnamespace
      AND proc.prosecdef
      AND proc.proname IN (
        'consume_store_checkout_rate_limit',
        'create_store_order_atomic',
        'prepare_store_payment_attempt',
        'attach_store_razorpay_order',
        'set_store_payment_attempt_state',
        'get_store_order_status',
        'get_store_payment_context',
        'get_store_payment_context_by_provider_order',
        'get_store_payment_context_by_payment_id',
        'record_store_payment_authorized',
        'record_store_payment_failed',
        'confirm_store_payment_atomic',
        'claim_store_webhook_event',
        'finish_store_webhook_event',
        'apply_store_refund_atomic',
        'record_store_refund_failed'
      )
      AND NOT (
        coalesce(proc.proconfig, ARRAY[]::text[])
        @> ARRAY['search_path=""']::text[]
      )
  ) THEN
    RAISE EXCEPTION 'A Store SECURITY DEFINER function is missing an empty search_path.';
  END IF;

  IF NOT (
    SELECT relrowsecurity
    FROM pg_class
    WHERE oid = 'public.store_payment_attempts'::regclass
  )
    OR NOT (
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.store_payment_transactions'::regclass
    )
    OR NOT (
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.store_refunds'::regclass
    )
    OR NOT (
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.store_orders'::regclass
    )
    OR NOT (
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.store_order_items'::regclass
    )
    OR NOT (
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.store_payments'::regclass
    )
    OR NOT (
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.store_webhook_events'::regclass
    )
    OR NOT (
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.store_order_events'::regclass
    )
    OR has_table_privilege('anon', 'public.store_orders', 'SELECT')
    OR has_table_privilege('authenticated', 'public.store_orders', 'SELECT')
    OR has_table_privilege('anon', 'public.store_order_items', 'INSERT')
    OR has_table_privilege('authenticated', 'public.store_order_items', 'INSERT')
    OR has_table_privilege('service_role', 'public.store_order_items', 'INSERT')
    OR has_table_privilege('anon', 'public.store_order_items', 'UPDATE')
    OR has_table_privilege('authenticated', 'public.store_order_items', 'UPDATE')
    OR has_table_privilege('service_role', 'public.store_order_items', 'UPDATE')
    OR has_table_privilege('anon', 'public.store_order_items', 'DELETE')
    OR has_table_privilege('authenticated', 'public.store_order_items', 'DELETE')
    OR has_table_privilege('service_role', 'public.store_order_items', 'DELETE')
    OR has_function_privilege(
      'anon',
      'public.create_store_order_atomic(text,text,text,text,text,text,text,text,text,jsonb,jsonb,text,bigint,bigint,bigint,bigint)',
      'EXECUTE'
    )
    OR EXISTS (
      SELECT 1
      FROM pg_proc AS proc
      WHERE proc.pronamespace = 'public'::regnamespace
        AND proc.proname IN (
          'consume_store_checkout_rate_limit',
          'create_store_order_atomic',
          'prepare_store_payment_attempt',
          'attach_store_razorpay_order',
          'set_store_payment_attempt_state',
          'get_store_order_status',
          'get_store_payment_context',
          'get_store_payment_context_by_provider_order',
          'get_store_payment_context_by_payment_id',
          'record_store_payment_authorized',
          'record_store_payment_failed',
          'confirm_store_payment_atomic',
          'claim_store_webhook_event',
          'finish_store_webhook_event',
          'apply_store_refund_atomic',
          'record_store_refund_failed'
        )
        AND (
          has_function_privilege('anon', proc.oid, 'EXECUTE')
          OR has_function_privilege('authenticated', proc.oid, 'EXECUTE')
        )
    )
  THEN
    RAISE EXCEPTION 'Store checkout privilege or RLS preflight failed.';
  END IF;

  v_create_result := public.create_store_order_atomic(
    v_idempotency_hash,
    v_access_token_hash,
    v_request_hash,
    'Verification Customer',
    'verification@example.com',
    '+918310808011',
    '+918310808011',
    'both',
    '',
    '{"termsAccepted":true,"privacyAccepted":true,"cancellationRefundAccepted":true,"termsVersion":"verification-only","privacyVersion":"verification-only","cancellationRefundVersion":"verification-only","acceptedAt":"2026-12-01T00:00:00Z"}'::jsonb,
    '[{"product_id":"career-fresher-resume","product_slug":"fresher-resume","product_name":"Verification resume service","category_id":"career-services","configuration":{},"selected_addons":[],"pricing_breakdown":{"lines":[],"totalPaise":9900},"delivery_speed":"standard","quantity":1,"unit_price_paise":9900,"total_price_paise":9900}]'::jsonb,
    'verification-only',
    9900,
    0,
    0,
    9900
  );

  IF v_create_result->>'created' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Successful order creation verification failed.';
  END IF;
  v_order_id := (v_create_result->>'orderId')::uuid;

  v_duplicate_result := public.create_store_order_atomic(
    v_idempotency_hash,
    v_access_token_hash,
    v_request_hash,
    'Verification Customer',
    'verification@example.com',
    '+918310808011',
    '+918310808011',
    'both',
    '',
    '{"termsAccepted":true,"privacyAccepted":true,"cancellationRefundAccepted":true,"termsVersion":"verification-only","privacyVersion":"verification-only","cancellationRefundVersion":"verification-only","acceptedAt":"2026-12-01T00:00:00Z"}'::jsonb,
    '[{"product_id":"career-fresher-resume","product_slug":"fresher-resume","product_name":"Verification resume service","category_id":"career-services","configuration":{},"selected_addons":[],"pricing_breakdown":{"lines":[],"totalPaise":9900},"delivery_speed":"standard","quantity":1,"unit_price_paise":9900,"total_price_paise":9900}]'::jsonb,
    'verification-only',
    9900,
    0,
    0,
    9900
  );
  IF v_duplicate_result->>'created' IS DISTINCT FROM 'false'
    OR v_duplicate_result->>'orderId' IS DISTINCT FROM v_order_id::text
  THEN
    RAISE EXCEPTION 'Duplicate checkout idempotency verification failed.';
  END IF;

  v_rejected := false;
  BEGIN
    v_invalid_result := public.create_store_order_atomic(
      md5('store-checkout-invalid-amount') || md5('store-checkout-invalid-amount'),
      v_access_token_hash,
      v_request_hash,
      'Verification Customer',
      'verification@example.com',
      '+918310808011',
      '+918310808011',
      'both',
      '',
      '{"termsAccepted":true,"privacyAccepted":true,"cancellationRefundAccepted":true,"termsVersion":"verification-only","privacyVersion":"verification-only","cancellationRefundVersion":"verification-only","acceptedAt":"2026-12-01T00:00:00Z"}'::jsonb,
      '[{"product_id":"career-fresher-resume","product_slug":"fresher-resume","product_name":"Verification resume service","category_id":"career-services","configuration":{},"selected_addons":[],"pricing_breakdown":{"lines":[],"totalPaise":9900},"delivery_speed":"standard","quantity":1,"unit_price_paise":9900,"total_price_paise":9900}]'::jsonb,
      'verification-only',
      9900,
      0,
      0,
      9901
    );
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Invalid order amount was not rejected.';
  END IF;

  v_attempt := public.prepare_store_payment_attempt(
    v_create_result->>'orderNumber',
    v_access_token_hash,
    v_request_hash
  );
  IF v_attempt->>'state' IS DISTINCT FROM 'creating' THEN
    RAISE EXCEPTION 'Payment attempt creation verification failed.';
  END IF;
  v_repeated_attempt := public.prepare_store_payment_attempt(
    v_create_result->>'orderNumber',
    v_access_token_hash,
    v_request_hash
  );
  IF v_repeated_attempt->>'state' IS DISTINCT FROM 'in_progress'
    OR v_repeated_attempt->>'attemptId' IS DISTINCT FROM v_attempt->>'attemptId'
    OR (
      SELECT count(*) FROM public.store_payment_attempts
      WHERE order_id = v_order_id
    ) <> 1
  THEN
    RAISE EXCEPTION 'Repeated payment attempt reuse verification failed.';
  END IF;
  UPDATE public.store_payment_attempts
  SET processing_started_at = now() - interval '6 minutes'
  WHERE id = (v_attempt->>'attemptId')::uuid;
  v_repeated_attempt := public.prepare_store_payment_attempt(
    v_create_result->>'orderNumber',
    v_access_token_hash,
    v_request_hash
  );
  IF v_repeated_attempt->>'state' IS DISTINCT FROM 'reconciliation_required' THEN
    RAISE EXCEPTION 'Stale payment attempt recovery verification failed.';
  END IF;
  PERFORM public.attach_store_razorpay_order(
    (v_attempt->>'attemptId')::uuid,
    'order_verifyonly001'
  );

  v_claim := public.claim_store_webhook_event('evt_verify_active', 'payment.failed');
  IF v_claim->>'status' IS DISTINCT FROM 'claimed' THEN
    RAISE EXCEPTION 'Initial webhook claim verification failed.';
  END IF;
  v_event_token := (v_claim->>'processingToken')::uuid;
  IF public.claim_store_webhook_event('evt_verify_active', 'payment.failed')->>'status'
    IS DISTINCT FROM 'processing'
  THEN
    RAISE EXCEPTION 'Active webhook events were not distinguished from duplicates.';
  END IF;
  IF NOT public.finish_store_webhook_event(
    'evt_verify_active', v_event_token, 'failed'
  ) THEN
    RAISE EXCEPTION 'Retryable webhook failure was not recorded.';
  END IF;
  v_claim := public.claim_store_webhook_event('evt_verify_active', 'payment.failed');
  IF v_claim->>'status' IS DISTINCT FROM 'claimed' THEN
    RAISE EXCEPTION 'Failed webhook event was not claimable for retry.';
  END IF;
  IF NOT public.finish_store_webhook_event(
    'evt_verify_active',
    (v_claim->>'processingToken')::uuid,
    'processed'
  ) THEN
    RAISE EXCEPTION 'Webhook completion verification failed.';
  END IF;
  IF public.claim_store_webhook_event('evt_verify_active', 'payment.failed')->>'status'
    IS DISTINCT FROM 'processed'
  THEN
    RAISE EXCEPTION 'Completed webhook duplicate verification failed.';
  END IF;
  v_claim := public.claim_store_webhook_event('evt_verify_refund_failed', 'refund.failed');
  IF v_claim->>'status' IS DISTINCT FROM 'claimed'
    OR NOT public.finish_store_webhook_event(
      'evt_verify_refund_failed',
      (v_claim->>'processingToken')::uuid,
      'processed'
    )
  THEN
    RAISE EXCEPTION 'Refund failure webhook event verification failed.';
  END IF;

  v_failure_recorded := public.record_store_payment_failed(
    'order_verifyonly001',
    'pay_verifyfailed001',
    9900,
    'INR'
  );
  IF NOT v_failure_recorded THEN
    RAISE EXCEPTION 'Initial failed payment state verification failed.';
  END IF;
  v_authorized := public.record_store_payment_authorized(
    'order_verifyonly001',
    'pay_verifyfailed001',
    9900,
    'INR',
    'verification'
  );
  IF v_authorized->>'paymentStatus' IS DISTINCT FROM 'authorized' THEN
    RAISE EXCEPTION 'Failed-to-authorized transition verification failed.';
  END IF;
  IF NOT public.record_store_payment_failed(
    'order_verifyonly001',
    'pay_verifyfailed001',
    9900,
    'INR'
  ) THEN
    RAISE EXCEPTION 'Delayed failure event was not treated as handled.';
  END IF;
  SELECT payment_status INTO v_order_payment_status
  FROM public.store_orders WHERE id = v_order_id;
  IF v_order_payment_status IS DISTINCT FROM 'authorized' THEN
    RAISE EXCEPTION 'Delayed failure event downgraded an authorized payment.';
  END IF;

  v_capture := public.confirm_store_payment_atomic(
    'order_verifyonly001',
    'pay_verifyfailed001',
    9900,
    'INR',
    'verification'
  );
  IF v_capture->>'paymentStatus' IS DISTINCT FROM 'paid' THEN
    RAISE EXCEPTION 'Authorized-to-captured transition verification failed.';
  END IF;
  v_status_result := public.get_store_order_status(
    v_create_result->>'orderNumber',
    v_access_token_hash
  );
  IF v_status_result->>'paymentStatus' IS DISTINCT FROM 'paid'
    OR v_status_result->>'paymentReference' IS DISTINCT FROM 'pay_verifyfailed001'
  THEN
    RAISE EXCEPTION 'Captured payment status or reference was not returned securely.';
  END IF;
  IF NOT public.record_store_payment_failed(
    'order_verifyonly001',
    'pay_verifyfailed001',
    9900,
    'INR'
  ) THEN
    RAISE EXCEPTION 'Delayed post-capture failure event was not treated as handled.';
  END IF;
  SELECT payment_status INTO v_order_payment_status
  FROM public.store_orders WHERE id = v_order_id;
  IF v_order_payment_status IS DISTINCT FROM 'paid' THEN
    RAISE EXCEPTION 'Delayed post-capture failure event downgraded a paid order.';
  END IF;

  v_duplicate_capture := public.confirm_store_payment_atomic(
    'order_verifyonly001',
    'pay_verifyfailed001',
    9900,
    'INR',
    'verification'
  );
  IF v_duplicate_capture->>'duplicate' IS DISTINCT FROM 'true'
    OR v_duplicate_capture->>'duplicateCapture' IS DISTINCT FROM 'false'
  THEN
    RAISE EXCEPTION 'Repeated capture accounting verification failed.';
  END IF;

  v_refund := public.record_store_refund_failed(
    'rfnd_verifyfailed001',
    'pay_verifyfailed001',
    500
  );
  IF v_refund->>'paymentStatus' IS DISTINCT FROM 'paid'
    OR (
      SELECT refunded_amount_paise
      FROM public.store_payment_transactions
      WHERE razorpay_payment_id = 'pay_verifyfailed001'
    ) <> 0
  THEN
    RAISE EXCEPTION 'Failed refund incorrectly changed captured payment accounting.';
  END IF;
  v_refund := public.apply_store_refund_atomic(
    'rfnd_verifyfailed001',
    'pay_verifyfailed001',
    500
  );
  v_refund := public.apply_store_refund_atomic(
    'rfnd_verifypartial001',
    'pay_verifyfailed001',
    2000
  );
  SELECT payment_status INTO v_order_payment_status
  FROM public.store_orders WHERE id = v_order_id;
  IF v_order_payment_status IS DISTINCT FROM 'partially_refunded' THEN
    RAISE EXCEPTION 'Partial refund verification failed.';
  END IF;
  UPDATE public.store_orders
  SET order_status = 'requirements_received'
  WHERE id = v_order_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Partial refund incorrectly blocked service progression.';
  END IF;
  UPDATE public.store_orders
  SET order_status = 'confirmed'
  WHERE id = v_order_id;

  PERFORM public.apply_store_refund_atomic(
    'rfnd_verifyfull001',
    'pay_verifyfailed001',
    7400
  );
  SELECT payment_status, order_status
  INTO v_order_payment_status, v_order_status
  FROM public.store_orders WHERE id = v_order_id;
  IF v_order_payment_status IS DISTINCT FROM 'refunded' THEN
    RAISE EXCEPTION 'Full refund verification failed.';
  END IF;
  IF v_order_status IS DISTINCT FROM 'confirmed' THEN
    RAISE EXCEPTION 'Full refund changed the order history status.';
  END IF;

  v_duplicate_capture := public.confirm_store_payment_atomic(
    'order_verifyonly001',
    'pay_verifyduplicate001',
    9900,
    'INR',
    'verification'
  );
  IF v_duplicate_capture->>'duplicateCapture' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Separate duplicate capture was not accounted for.';
  END IF;
  PERFORM public.apply_store_refund_atomic(
    'rfnd_verifyduplicate001',
    'pay_verifyduplicate001',
    9900
  );
  IF (
    SELECT count(*)
    FROM public.store_payment_transactions
    WHERE payment_id = (
      SELECT id FROM public.store_payments
      WHERE razorpay_order_id = 'order_verifyonly001'
    )
  ) <> 2 THEN
    RAISE EXCEPTION 'Distinct captured payment IDs were not accounted separately.';
  END IF;
  IF (
    SELECT count(*)
    FROM public.store_order_events
    WHERE order_id = v_order_id
      AND event_type = 'payment.duplicate_capture'
  ) <> 1 THEN
    RAISE EXCEPTION 'Duplicate capture reconciliation event was not retained.';
  END IF;
  SELECT payment_status, payment_reconciliation_required
  INTO v_order_payment_status, v_reconciliation_required
  FROM public.store_orders WHERE id = v_order_id;
  IF v_order_payment_status IS DISTINCT FROM 'refunded' THEN
    RAISE EXCEPTION 'Net full refund after duplicate capture was not calculated.';
  END IF;
  IF NOT v_reconciliation_required THEN
    RAISE EXCEPTION 'Duplicate capture did not require reconciliation.';
  END IF;

  UPDATE public.store_orders
  SET order_status = 'cancelled'
  WHERE id = v_order_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Refunded order could not retain a cancellation history status.';
  END IF;

  FOREACH v_fulfilment_status IN ARRAY ARRAY[
    'confirmed',
    'requirements_received',
    'accepted',
    'in_progress',
    'ready_for_delivery',
    'delivered',
    'completed'
  ] LOOP
    BEGIN
      EXECUTE
        'UPDATE public.store_orders SET order_status = $1 WHERE id = $2'
        USING v_fulfilment_status, v_order_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      IF v_rows = 1 THEN
        v_transition_succeeded := true;
        EXIT;
      END IF;
    EXCEPTION
      WHEN SQLSTATE 'P0001' THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        IF v_message = 'A refunded or unreconciled Store order cannot proceed to fulfilment.' THEN
          v_fulfilment_blocked := true;
        ELSE
          RAISE;
        END IF;
    END;
  END LOOP;
  IF NOT v_fulfilment_blocked THEN
    IF v_transition_succeeded THEN
      RAISE EXCEPTION 'Fully refunded order accepted a fulfilment transition.';
    END IF;
    RAISE EXCEPTION 'No supported fulfilment status was available to verify the refund guard.';
  END IF;
END;
$verification$;

RESET ROLE;

DO $snapshot_verification$
DECLARE
  v_order_id uuid;
  v_item_id uuid;
  v_rejected boolean;
  v_sqlstate text;
  v_message text;
BEGIN
  SELECT id INTO v_order_id
  FROM public.store_orders
  WHERE checkout_idempotency_hash =
    md5('store-checkout-verification-idempotency')
    || md5('store-checkout-verification-idempotency');
  SELECT id INTO v_item_id
  FROM public.store_order_items
  WHERE order_id = v_order_id
  ORDER BY created_at, id
  LIMIT 1;
  IF v_order_id IS NULL OR v_item_id IS NULL THEN
    RAISE EXCEPTION 'Snapshot protection verification order is missing.';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.store_order_items (
      order_id, product_id, product_slug, product_name, category_id,
      configuration, selected_addons, pricing_breakdown, delivery_speed,
      quantity, unit_price_paise, total_price_paise
    )
    VALUES (
      v_order_id, 'unauthorized-product', 'unauthorized-product',
      'Unauthorized snapshot', 'career-services', '{}'::jsonb, '[]'::jsonb,
      '{}'::jsonb, 'standard', 1, 100, 100
    );
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS
      v_sqlstate = RETURNED_SQLSTATE,
      v_message = MESSAGE_TEXT;
    IF v_sqlstate <> 'P0001'
      OR v_message <> 'Store order items may only be inserted during atomic order creation.'
    THEN
      RAISE;
    END IF;
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Unauthorized order item insertion was accepted.';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE public.store_order_items
    SET product_name = product_name || ' tampered'
    WHERE id = v_item_id;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS
      v_sqlstate = RETURNED_SQLSTATE,
      v_message = MESSAGE_TEXT;
    IF v_sqlstate <> 'P0001'
      OR v_message <> 'Store order item snapshots are immutable.'
    THEN
      RAISE;
    END IF;
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Order item snapshot update was accepted.';
  END IF;

  v_rejected := false;
  BEGIN
    DELETE FROM public.store_order_items WHERE id = v_item_id;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS
      v_sqlstate = RETURNED_SQLSTATE,
      v_message = MESSAGE_TEXT;
    IF v_sqlstate <> 'P0001'
      OR v_message <> 'Store order item snapshots are immutable.'
    THEN
      RAISE;
    END IF;
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Order item snapshot deletion was accepted.';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE public.store_orders
    SET customer_name = customer_name || ' tampered'
    WHERE id = v_order_id;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS
      v_sqlstate = RETURNED_SQLSTATE,
      v_message = MESSAGE_TEXT;
    IF v_sqlstate <> 'P0001'
      OR v_message <> 'Store order snapshots are immutable.'
    THEN
      RAISE;
    END IF;
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Order snapshot update was accepted.';
  END IF;
END;
$snapshot_verification$;

ROLLBACK;
