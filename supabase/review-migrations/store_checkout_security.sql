-- OWNER REVIEW ONLY.
-- This file is intentionally outside supabase/migrations and has not been run.
-- Apply only after review, backup, staging verification, and explicit approval.

BEGIN;

ALTER TABLE public.store_orders
  ADD COLUMN checkout_idempotency_hash text,
  ADD COLUMN checkout_request_hash text,
  ADD COLUMN customer_access_token_hash text,
  ADD COLUMN payment_reconciliation_required boolean NOT NULL DEFAULT false,
  ADD COLUMN consent_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT store_orders_customer_access_token_hash_key
    UNIQUE (customer_access_token_hash),
  ADD CONSTRAINT store_orders_checkout_idempotency_hash_key
    UNIQUE (checkout_idempotency_hash);

ALTER TABLE public.store_payments
  ADD COLUMN payment_attempt_id uuid;

ALTER TABLE public.store_webhook_events
  ADD COLUMN processing_token uuid,
  ADD COLUMN processing_started_at timestamptz,
  ADD COLUMN processing_attempts integer NOT NULL DEFAULT 0
    CHECK (processing_attempts >= 0),
  ADD COLUMN last_error_code text;

CREATE UNIQUE INDEX store_payments_razorpay_order_id_unique
  ON public.store_payments (razorpay_order_id);

CREATE TABLE public.store_payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.store_orders(id) ON DELETE RESTRICT,
  attempt_number integer NOT NULL CHECK (attempt_number BETWEEN 1 AND 3),
  provider_receipt text NOT NULL UNIQUE,
  razorpay_order_id text UNIQUE,
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  state text NOT NULL DEFAULT 'creating'
    CHECK (state IN (
      'creating',
      'provider_order_created',
      'reconciliation_required',
      'failed'
    )),
  failure_code text,
  processing_started_at timestamptz NOT NULL DEFAULT now(),
  reconciled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, attempt_number)
);

ALTER TABLE public.store_payments
  ADD CONSTRAINT store_payments_payment_attempt_id_fkey
    FOREIGN KEY (payment_attempt_id)
    REFERENCES public.store_payment_attempts(id)
    ON DELETE RESTRICT,
  ADD CONSTRAINT store_payments_payment_attempt_id_key
    UNIQUE (payment_attempt_id);

CREATE INDEX store_payment_attempts_order_id_idx
  ON public.store_payment_attempts (order_id, attempt_number DESC);

CREATE TRIGGER store_payment_attempts_updated_at
BEFORE UPDATE ON public.store_payment_attempts
FOR EACH ROW
EXECUTE FUNCTION public.store_set_updated_at();

CREATE TABLE public.store_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.store_payments(id) ON DELETE RESTRICT,
  payment_transaction_id uuid NOT NULL,
  razorpay_refund_id text NOT NULL UNIQUE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  refund_status text NOT NULL CHECK (refund_status IN ('processed', 'failed')),
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.store_payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.store_payments(id) ON DELETE RESTRICT,
  razorpay_payment_id text NOT NULL UNIQUE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  payment_status text NOT NULL
    CHECK (payment_status IN (
      'authorized', 'captured', 'failed', 'partially_refunded', 'refunded'
    )),
  refunded_amount_paise bigint NOT NULL DEFAULT 0
    CHECK (refunded_amount_paise >= 0 AND refunded_amount_paise <= amount_paise),
  payment_method text,
  signature_verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_refunds
  ADD CONSTRAINT store_refunds_payment_transaction_id_fkey
    FOREIGN KEY (payment_transaction_id)
    REFERENCES public.store_payment_transactions(id)
    ON DELETE RESTRICT;

CREATE INDEX store_payment_transactions_payment_id_idx
  ON public.store_payment_transactions (payment_id);

CREATE INDEX store_refunds_payment_id_idx
  ON public.store_refunds (payment_id);

CREATE TRIGGER store_payment_transactions_updated_at
BEFORE UPDATE ON public.store_payment_transactions
FOR EACH ROW
EXECUTE FUNCTION public.store_set_updated_at();

CREATE TABLE public.store_checkout_rate_limits (
  scope text NOT NULL CHECK (scope IN ('create-order', 'verify-payment', 'order-status')),
  key_hash text NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  PRIMARY KEY (scope, key_hash)
);

CREATE INDEX store_checkout_rate_limits_window_idx
  ON public.store_checkout_rate_limits (window_started_at);

CREATE OR REPLACE FUNCTION public.prevent_store_order_snapshot_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF ROW(
    OLD.checkout_idempotency_hash,
    OLD.checkout_request_hash,
    OLD.customer_access_token_hash,
    OLD.consent_snapshot,
    OLD.customer_name,
    OLD.customer_email,
    OLD.customer_phone,
    OLD.customer_whatsapp,
    OLD.delivery_method,
    OLD.customer_requirements,
    OLD.currency,
    OLD.subtotal_paise,
    OLD.discount_paise,
    OLD.tax_paise,
    OLD.total_paise,
    OLD.pricing_version
  ) IS DISTINCT FROM ROW(
    NEW.checkout_idempotency_hash,
    NEW.checkout_request_hash,
    NEW.customer_access_token_hash,
    NEW.consent_snapshot,
    NEW.customer_name,
    NEW.customer_email,
    NEW.customer_phone,
    NEW.customer_whatsapp,
    NEW.delivery_method,
    NEW.customer_requirements,
    NEW.currency,
    NEW.subtotal_paise,
    NEW.discount_paise,
    NEW.tax_paise,
    NEW.total_paise,
    NEW.pricing_version
  ) THEN
    RAISE EXCEPTION 'Store order snapshots are immutable.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER store_orders_snapshot_immutable
BEFORE UPDATE ON public.store_orders
FOR EACH ROW
EXECUTE FUNCTION public.prevent_store_order_snapshot_changes();

CREATE OR REPLACE FUNCTION public.prevent_store_order_item_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Store order item snapshots are immutable.';
END;
$$;

CREATE TRIGGER store_order_items_snapshot_immutable
BEFORE UPDATE OR DELETE ON public.store_order_items
FOR EACH ROW
EXECUTE FUNCTION public.prevent_store_order_item_mutation();

CREATE OR REPLACE FUNCTION public.guard_store_order_item_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF pg_catalog.current_setting('app.store_order_creation_order_id', true)
    IS DISTINCT FROM NEW.order_id::text
  THEN
    RAISE EXCEPTION 'Store order items may only be inserted during atomic order creation.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER store_order_items_atomic_insert_only
BEFORE INSERT ON public.store_order_items
FOR EACH ROW
EXECUTE FUNCTION public.guard_store_order_item_insert();

REVOKE INSERT, UPDATE, DELETE ON TABLE public.store_order_items
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.prevent_fulfilment_after_store_refund()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (
      OLD.payment_status = 'refunded'
      OR NEW.payment_status = 'refunded'
      OR OLD.payment_reconciliation_required
      OR NEW.payment_reconciliation_required
    )
    AND NEW.order_status IS DISTINCT FROM OLD.order_status
    AND NEW.order_status IN (
      'confirmed',
      'requirements_received',
      'accepted',
      'in_progress',
      'ready_for_delivery',
      'delivered',
      'completed'
    )
  THEN
      RAISE EXCEPTION 'A refunded or unreconciled Store order cannot proceed to fulfilment.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER store_orders_refund_fulfilment_guard
BEFORE UPDATE OF payment_status, order_status ON public.store_orders
FOR EACH ROW
EXECUTE FUNCTION public.prevent_fulfilment_after_store_refund();

ALTER TABLE public.store_payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_checkout_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_order_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.store_payment_attempts,
  public.store_payment_transactions,
  public.store_refunds,
  public.store_checkout_rate_limits
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE
  public.store_orders,
  public.store_order_items,
  public.store_payments,
  public.store_webhook_events,
  public.store_order_events
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.store_payment_attempts,
  public.store_payment_transactions,
  public.store_refunds,
  public.store_checkout_rate_limits
TO service_role;

CREATE OR REPLACE FUNCTION public.consume_store_checkout_rate_limit(
  p_scope text,
  p_key_hash text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_scope IS NULL
    OR p_key_hash IS NULL
    OR p_max_requests IS NULL
    OR p_window_seconds IS NULL
    OR p_scope NOT IN ('create-order', 'verify-payment', 'order-status')
    OR p_key_hash !~ '^[0-9a-f]{64}$'
    OR p_max_requests NOT BETWEEN 1 AND 100
    OR p_window_seconds NOT BETWEEN 1 AND 3600
  THEN
    RAISE EXCEPTION 'Invalid Store rate limit request.';
  END IF;

  INSERT INTO public.store_checkout_rate_limits AS limits (
    scope,
    key_hash,
    window_started_at,
    request_count
  )
  VALUES (p_scope, p_key_hash, v_now, 1)
  ON CONFLICT (scope, key_hash) DO UPDATE
  SET window_started_at = CASE
        WHEN limits.window_started_at <= v_now - make_interval(secs => p_window_seconds)
          THEN v_now
        ELSE limits.window_started_at
      END,
      request_count = CASE
        WHEN limits.window_started_at <= v_now - make_interval(secs => p_window_seconds)
          THEN 1
        ELSE limits.request_count + 1
      END
  RETURNING request_count INTO v_count;

  IF mod(extract(epoch FROM v_now)::bigint, 100) = 0 THEN
    DELETE FROM public.store_checkout_rate_limits
    WHERE window_started_at < v_now - interval '1 day';
  END IF;

  RETURN v_count <= p_max_requests;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_store_checkout_rate_limit(text, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_store_checkout_rate_limit(text, text, integer, integer)
  TO service_role;

CREATE OR REPLACE FUNCTION public.create_store_order_atomic(
  p_idempotency_hash text,
  p_access_token_hash text,
  p_request_hash text,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_customer_whatsapp text,
  p_delivery_method text,
  p_customer_requirements text,
  p_consent_snapshot jsonb,
  p_items jsonb,
  p_pricing_version text,
  p_subtotal_paise bigint,
  p_discount_paise bigint,
  p_tax_paise bigint,
  p_total_paise bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_item jsonb;
  v_item_count integer;
  v_item_sum bigint := 0;
  v_quantity integer;
  v_unit_price bigint;
  v_total_price bigint;
  v_created boolean := false;
BEGIN
  IF p_idempotency_hash IS NULL OR p_idempotency_hash !~ '^[0-9a-f]{64}$'
    OR p_access_token_hash IS NULL OR p_access_token_hash !~ '^[0-9a-f]{64}$'
    OR p_request_hash IS NULL OR p_request_hash !~ '^[0-9a-f]{64}$'
    OR p_customer_name IS NULL
    OR length(btrim(coalesce(p_customer_name, ''))) NOT BETWEEN 2 AND 120
    OR p_customer_email IS NULL
    OR length(btrim(coalesce(p_customer_email, ''))) NOT BETWEEN 3 AND 254
    OR p_customer_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR p_customer_phone IS NULL
    OR p_customer_phone !~ '^\+[1-9][0-9]{7,14}$'
    OR (p_customer_whatsapp IS NOT NULL AND p_customer_whatsapp !~ '^\+[1-9][0-9]{7,14}$')
    OR p_delivery_method IS NULL
    OR p_delivery_method NOT IN ('whatsapp', 'email', 'both')
    OR (p_delivery_method IN ('whatsapp', 'both') AND p_customer_whatsapp IS NULL)
    OR length(coalesce(p_customer_requirements, '')) > 5000
    OR p_consent_snapshot IS NULL
    OR jsonb_typeof(p_consent_snapshot) <> 'object'
    OR p_consent_snapshot->>'termsAccepted' IS DISTINCT FROM 'true'
    OR p_consent_snapshot->>'privacyAccepted' IS DISTINCT FROM 'true'
    OR p_consent_snapshot->>'cancellationRefundAccepted' IS DISTINCT FROM 'true'
    OR nullif(btrim(coalesce(p_consent_snapshot->>'termsVersion', '')), '') IS NULL
    OR nullif(btrim(coalesce(p_consent_snapshot->>'privacyVersion', '')), '') IS NULL
    OR nullif(btrim(coalesce(p_consent_snapshot->>'cancellationRefundVersion', '')), '') IS NULL
    OR nullif(btrim(coalesce(p_consent_snapshot->>'acceptedAt', '')), '') IS NULL
    OR p_pricing_version IS NULL
    OR length(btrim(coalesce(p_pricing_version, ''))) NOT BETWEEN 1 AND 100
    OR p_subtotal_paise IS NULL OR p_subtotal_paise <= 0
    OR p_discount_paise IS NULL OR p_discount_paise <> 0
    OR p_tax_paise IS NULL OR p_tax_paise <> 0
    OR p_total_paise IS NULL OR p_total_paise <> p_subtotal_paise
    OR p_items IS NULL
    OR jsonb_typeof(p_items) <> 'array'
  THEN
    RAISE EXCEPTION 'Invalid Store order request.';
  END IF;

  SELECT count(*) INTO v_item_count FROM jsonb_array_elements(p_items);
  IF v_item_count < 1 OR v_item_count > 10 THEN
    RAISE EXCEPTION 'Invalid Store order items.';
  END IF;

  SELECT id INTO v_order.id
  FROM public.store_orders
  WHERE checkout_idempotency_hash = p_idempotency_hash
  FOR UPDATE;

  IF FOUND THEN
    SELECT * INTO v_order
    FROM public.store_orders
    WHERE id = v_order.id;

    IF v_order.checkout_request_hash <> p_request_hash
      OR v_order.customer_access_token_hash <> p_access_token_hash
    THEN
      RAISE EXCEPTION 'Store idempotency conflict.';
    END IF;

    RETURN jsonb_build_object(
      'created', false,
      'orderId', v_order.id,
      'orderNumber', v_order.order_number,
      'totalPaise', v_order.total_paise
    );
  END IF;

  INSERT INTO public.store_orders (
    checkout_idempotency_hash,
    checkout_request_hash,
    customer_access_token_hash,
    consent_snapshot,
    customer_name,
    customer_email,
    customer_phone,
    customer_whatsapp,
    delivery_method,
    customer_requirements,
    currency,
    subtotal_paise,
    discount_paise,
    tax_paise,
    total_paise,
    payment_status,
    order_status,
    pricing_version
  )
  VALUES (
    p_idempotency_hash,
    p_request_hash,
    p_access_token_hash,
    p_consent_snapshot,
    btrim(p_customer_name),
    lower(btrim(p_customer_email)),
    p_customer_phone,
    p_customer_whatsapp,
    p_delivery_method,
    nullif(btrim(coalesce(p_customer_requirements, '')), ''),
    'INR',
    p_subtotal_paise,
    p_discount_paise,
    p_tax_paise,
    p_total_paise,
    'pending',
    'pending_payment',
    p_pricing_version
  )
  ON CONFLICT (checkout_idempotency_hash) DO NOTHING
  RETURNING * INTO v_order;

  IF v_order.id IS NULL THEN
    SELECT * INTO v_order
    FROM public.store_orders
    WHERE checkout_idempotency_hash = p_idempotency_hash
    FOR UPDATE;
    IF v_order.checkout_request_hash <> p_request_hash
      OR v_order.customer_access_token_hash <> p_access_token_hash
    THEN
      RAISE EXCEPTION 'Store idempotency conflict.';
    END IF;
    RETURN jsonb_build_object(
      'created', false,
      'orderId', v_order.id,
      'orderNumber', v_order.order_number,
      'totalPaise', v_order.total_paise
    );
  END IF;
  v_created := true;

  PERFORM pg_catalog.set_config(
    'app.store_order_creation_order_id',
    v_order.id::text,
    true
  );

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price_paise')::bigint;
    v_total_price := (v_item->>'total_price_paise')::bigint;
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
      OR v_quantity IS NULL
      OR v_unit_price IS NULL
      OR v_total_price IS NULL
      OR v_quantity <> 1
      OR v_unit_price <= 0
      OR v_total_price <> v_unit_price * v_quantity
      OR nullif(btrim(coalesce(v_item->>'product_id', '')), '') IS NULL
      OR nullif(btrim(coalesce(v_item->>'product_slug', '')), '') IS NULL
      OR nullif(btrim(coalesce(v_item->>'product_name', '')), '') IS NULL
      OR jsonb_typeof(v_item->'configuration') IS DISTINCT FROM 'object'
      OR jsonb_typeof(v_item->'selected_addons') IS DISTINCT FROM 'array'
      OR jsonb_typeof(v_item->'pricing_breakdown') IS DISTINCT FROM 'object'
      OR coalesce(v_item->>'delivery_speed', '') NOT IN ('standard', 'priority')
    THEN
      RAISE EXCEPTION 'Invalid Store order item snapshot.';
    END IF;

    INSERT INTO public.store_order_items (
      order_id,
      product_id,
      product_slug,
      product_name,
      category_id,
      configuration,
      selected_addons,
      pricing_breakdown,
      delivery_speed,
      quantity,
      unit_price_paise,
      total_price_paise
    )
    VALUES (
      v_order.id,
      v_item->>'product_id',
      v_item->>'product_slug',
      v_item->>'product_name',
      v_item->>'category_id',
      v_item->'configuration',
      v_item->'selected_addons',
      v_item->'pricing_breakdown',
      v_item->>'delivery_speed',
      v_quantity,
      v_unit_price,
      v_total_price
    );
    v_item_sum := v_item_sum + v_total_price;
  END LOOP;

  PERFORM pg_catalog.set_config('app.store_order_creation_order_id', '', true);

  IF v_item_sum <> p_total_paise THEN
    RAISE EXCEPTION 'Store order item totals do not match.';
  END IF;

  INSERT INTO public.store_order_events (order_id, event_type, new_status, event_message, actor_type)
  VALUES (v_order.id, 'order.created', 'pending_payment', 'Store order created.', 'system');

  RETURN jsonb_build_object(
    'created', v_created,
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'totalPaise', v_order.total_paise
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_store_order_atomic(
  text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, bigint, bigint, bigint, bigint
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_store_order_atomic(
  text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, bigint, bigint, bigint, bigint
) TO service_role;

CREATE OR REPLACE FUNCTION public.prepare_store_payment_attempt(
  p_order_number text,
  p_access_token_hash text,
  p_request_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_attempt public.store_payment_attempts%ROWTYPE;
  v_attempt_count integer;
  v_receipt text;
BEGIN
  IF p_order_number IS NULL
    OR p_access_token_hash IS NULL
    OR p_access_token_hash !~ '^[0-9a-f]{64}$'
    OR p_request_hash IS NULL
    OR p_request_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid Store payment preparation request.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash
  FOR UPDATE;
  IF NOT FOUND OR v_order.checkout_request_hash <> p_request_hash
    OR v_order.payment_status NOT IN ('pending', 'failed')
    OR v_order.order_status <> 'pending_payment'
  THEN
    RAISE EXCEPTION 'Store order is not available for payment.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.store_payment_attempts
  WHERE order_id = v_order.id
    AND state IN ('creating', 'provider_order_created', 'reconciliation_required')
  ORDER BY attempt_number DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_attempt.state = 'creating' THEN
      IF v_attempt.processing_started_at <= now() - interval '5 minutes' THEN
        UPDATE public.store_payment_attempts
        SET state = 'reconciliation_required',
            failure_code = 'provider_outcome_unknown',
            updated_at = now()
        WHERE id = v_attempt.id;
        v_attempt.state := 'reconciliation_required';
      ELSE
        RETURN jsonb_build_object(
          'attemptId', v_attempt.id,
          'orderId', v_order.id,
          'orderNumber', v_order.order_number,
          'receipt', v_attempt.provider_receipt,
          'amountPaise', v_order.total_paise,
          'state', 'in_progress',
          'razorpayOrderId', NULL
        );
      END IF;
    END IF;
    RETURN jsonb_build_object(
      'attemptId', v_attempt.id,
      'orderId', v_order.id,
      'orderNumber', v_order.order_number,
      'receipt', v_attempt.provider_receipt,
      'amountPaise', v_order.total_paise,
      'state', v_attempt.state,
      'razorpayOrderId', v_attempt.razorpay_order_id
    );
  END IF;

  SELECT count(*) INTO v_attempt_count
  FROM public.store_payment_attempts
  WHERE order_id = v_order.id;
  IF v_attempt_count >= 3 THEN
    RAISE EXCEPTION 'Payment attempt limit reached.';
  END IF;

  v_receipt := 'TIA-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 32);
  INSERT INTO public.store_payment_attempts (
    order_id,
    attempt_number,
    provider_receipt,
    request_hash
  )
  VALUES (
    v_order.id,
    v_attempt_count + 1,
    v_receipt,
    p_request_hash
  )
  RETURNING * INTO v_attempt;

  RETURN jsonb_build_object(
    'attemptId', v_attempt.id,
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'receipt', v_attempt.provider_receipt,
    'amountPaise', v_order.total_paise,
    'state', v_attempt.state,
    'razorpayOrderId', v_attempt.razorpay_order_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_store_payment_attempt(text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_store_payment_attempt(text, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.attach_store_razorpay_order(
  p_attempt_id uuid,
  p_razorpay_order_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_attempt public.store_payment_attempts%ROWTYPE;
  v_order_id uuid;
  v_order public.store_orders%ROWTYPE;
  v_payment public.store_payments%ROWTYPE;
BEGIN
  IF p_attempt_id IS NULL
    OR p_razorpay_order_id IS NULL
    OR p_razorpay_order_id !~ '^order_[A-Za-z0-9]+$'
  THEN
    RAISE EXCEPTION 'Invalid provider order mapping.';
  END IF;

  SELECT order_id INTO v_order_id
  FROM public.store_payment_attempts
  WHERE id = p_attempt_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment attempt not found.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store order not found for payment attempt.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.store_payment_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment attempt not found.';
  END IF;
  IF v_attempt.order_id <> v_order.id THEN
    RAISE EXCEPTION 'Payment attempt order mapping changed.';
  END IF;

  IF v_attempt.razorpay_order_id IS NOT NULL
    AND v_attempt.razorpay_order_id <> p_razorpay_order_id
  THEN
    RAISE EXCEPTION 'Provider order mapping conflict.';
  END IF;
  IF v_attempt.state NOT IN ('creating', 'reconciliation_required', 'provider_order_created') THEN
    RAISE EXCEPTION 'Payment attempt is not attachable.';
  END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id;
  IF FOUND AND (
    v_payment.order_id <> v_order.id OR
    v_payment.payment_attempt_id <> v_attempt.id
  ) THEN
    RAISE EXCEPTION 'Provider order is already associated.';
  END IF;

  IF NOT FOUND THEN
    INSERT INTO public.store_payments (
      order_id,
      payment_attempt_id,
      provider,
      razorpay_order_id,
      amount_paise,
      currency,
      payment_status
    )
    VALUES (
      v_order.id,
      v_attempt.id,
      'razorpay',
      p_razorpay_order_id,
      v_order.total_paise,
      'INR',
      'created'
    );
  END IF;

  UPDATE public.store_payment_attempts
  SET razorpay_order_id = p_razorpay_order_id,
      state = 'provider_order_created',
      failure_code = NULL,
      reconciled_at = now(),
      updated_at = now()
  WHERE id = v_attempt.id;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'razorpayOrderId', p_razorpay_order_id,
    'amountPaise', v_order.total_paise
  );
END;
$$;

REVOKE ALL ON FUNCTION public.attach_store_razorpay_order(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_store_razorpay_order(uuid, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.set_store_payment_attempt_state(
  p_attempt_id uuid,
  p_state text,
  p_failure_code text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order_id uuid;
BEGIN
  IF p_attempt_id IS NULL
    OR p_state IS NULL
    OR p_state NOT IN ('failed', 'reconciliation_required')
  THEN
    RAISE EXCEPTION 'Invalid payment attempt state.';
  END IF;

  SELECT order_id INTO v_order_id
  FROM public.store_payment_attempts
  WHERE id = p_attempt_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  PERFORM 1
  FROM public.store_orders
  WHERE id = v_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.store_payment_attempts
  SET state = p_state,
      failure_code = left(coalesce(p_failure_code, 'provider_error'), 80),
      updated_at = now()
  WHERE id = p_attempt_id
    AND state IN ('creating', 'reconciliation_required');
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_store_payment_attempt_state(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_store_payment_attempt_state(uuid, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_store_order_status(
  p_order_number text,
  p_access_token_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_items jsonb;
BEGIN
  IF p_order_number IS NULL
    OR p_access_token_hash IS NULL
    OR p_access_token_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid Store order status request.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'productId', product_id,
    'productSlug', product_slug,
    'productName', product_name,
    'categoryId', category_id,
    'configuration', configuration,
    'selectedAddons', selected_addons,
    'pricingBreakdown', pricing_breakdown,
    'deliverySpeed', delivery_speed,
    'quantity', quantity,
    'unitPricePaise', unit_price_paise,
    'totalPricePaise', total_price_paise
  ) ORDER BY created_at, id), '[]'::jsonb)
  INTO v_items
  FROM public.store_order_items
  WHERE order_id = v_order.id;

  RETURN jsonb_build_object(
    'orderNumber', v_order.order_number,
    'paymentStatus', v_order.payment_status,
    'orderStatus', v_order.order_status,
    'deliveryMethod', v_order.delivery_method,
    'pricingVersion', v_order.pricing_version,
    'subtotalPaise', v_order.subtotal_paise,
    'discountPaise', v_order.discount_paise,
    'taxPaise', v_order.tax_paise,
    'totalPaise', v_order.total_paise,
    'paymentReference', (
      SELECT payment_transaction.razorpay_payment_id
      FROM public.store_payment_transactions AS payment_transaction
      JOIN public.store_payments AS store_payment
        ON store_payment.id = payment_transaction.payment_id
      WHERE store_payment.order_id = v_order.id
        AND payment_transaction.payment_status IN (
          'captured', 'partially_refunded', 'refunded'
        )
      ORDER BY payment_transaction.verified_at ASC NULLS LAST,
        payment_transaction.created_at ASC
      LIMIT 1
    ),
    'currency', v_order.currency,
    'createdAt', v_order.created_at,
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_store_order_status(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_store_order_status(text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_store_payment_context(
  p_order_number text,
  p_access_token_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_payment public.store_payments%ROWTYPE;
BEGIN
  IF p_order_number IS NULL
    OR p_access_token_hash IS NULL
    OR p_access_token_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid Store payment context request.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE order_id = v_order.id
  ORDER BY created_at DESC
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'orderId', v_order.id,
      'orderNumber', v_order.order_number,
      'totalPaise', v_order.total_paise,
      'paymentStatus', v_order.payment_status,
      'razorpayOrderId', NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'totalPaise', v_order.total_paise,
    'orderPaymentStatus', v_order.payment_status,
    'razorpayOrderId', v_payment.razorpay_order_id,
    'paymentStatus', v_payment.payment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_store_payment_context(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_store_payment_context(text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_store_payment_context_by_provider_order(
  p_razorpay_order_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment public.store_payments%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
BEGIN
  IF p_razorpay_order_id IS NULL
    OR p_razorpay_order_id !~ '^order_[A-Za-z0-9]+$'
  THEN
    RAISE EXCEPTION 'Invalid provider order ID.';
  END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_payment.order_id;
  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'totalPaise', v_order.total_paise,
    'paymentStatus', v_order.payment_status,
    'providerPaymentStatus', v_payment.payment_status,
    'razorpayOrderId', v_payment.razorpay_order_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_store_payment_context_by_provider_order(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_store_payment_context_by_provider_order(text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_store_payment_context_by_payment_id(
  p_razorpay_payment_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_payment public.store_payments%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
BEGIN
  IF p_razorpay_payment_id IS NULL
    OR p_razorpay_payment_id !~ '^pay_[A-Za-z0-9]+$'
  THEN
    RAISE EXCEPTION 'Invalid provider payment ID.';
  END IF;

  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE id = v_transaction.payment_id;
  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_payment.order_id;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'totalPaise', v_order.total_paise,
    'paymentStatus', v_order.payment_status,
    'razorpayOrderId', v_payment.razorpay_order_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_store_payment_context_by_payment_id(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_store_payment_context_by_payment_id(text)
  TO service_role;

-- Payment mutation RPCs lock rows in this order: order, attempt, payment, transaction.
CREATE OR REPLACE FUNCTION public.record_store_payment_authorized(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_paise bigint,
  p_currency text,
  p_payment_method text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment public.store_payments%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_order_id uuid;
  v_attempt_id uuid;
BEGIN
  IF p_razorpay_order_id IS NULL
    OR p_razorpay_payment_id IS NULL
    OR p_amount_paise IS NULL
    OR p_currency IS NULL
    OR p_razorpay_order_id !~ '^order_[A-Za-z0-9]+$'
    OR p_razorpay_payment_id !~ '^pay_[A-Za-z0-9]+$'
  THEN
    RAISE EXCEPTION 'Invalid Store authorization request.';
  END IF;

  SELECT order_id, payment_attempt_id INTO v_order_id, v_attempt_id
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id;
  IF NOT FOUND OR v_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Payment mapping not found.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_order_id
  FOR UPDATE;

  PERFORM 1
  FROM public.store_payment_attempts
  WHERE id = v_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment attempt mapping not found.'; END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id
  FOR UPDATE;
  IF NOT FOUND OR v_payment.order_id <> v_order.id
    OR v_payment.payment_attempt_id <> v_attempt_id
  THEN
    RAISE EXCEPTION 'Payment mapping changed during authorization.';
  END IF;
  IF p_amount_paise <> v_order.total_paise
    OR p_amount_paise <> v_payment.amount_paise
    OR p_currency <> 'INR'
  THEN
    RAISE EXCEPTION 'Payment amount or currency mismatch.';
  END IF;
  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id
  FOR UPDATE;
  IF FOUND AND v_transaction.payment_id <> v_payment.id THEN
    RAISE EXCEPTION 'Payment ID is already associated with another order.';
  END IF;
  IF NOT FOUND THEN
    INSERT INTO public.store_payment_transactions (
      payment_id,
      razorpay_payment_id,
      amount_paise,
      currency,
      payment_status,
      payment_method,
      signature_verified,
      verified_at
    )
    VALUES (
      v_payment.id,
      p_razorpay_payment_id,
      p_amount_paise,
      p_currency,
      'authorized',
      left(coalesce(p_payment_method, ''), 40),
      true,
      now()
    )
    RETURNING * INTO v_transaction;
  ELSE
    UPDATE public.store_payment_transactions
    SET payment_status = CASE
          WHEN payment_status IN ('captured', 'partially_refunded', 'refunded')
            THEN payment_status
          ELSE 'authorized'
        END,
        payment_method = left(coalesce(p_payment_method, ''), 40),
        signature_verified = true,
        verified_at = now()
    WHERE id = v_transaction.id;
  END IF;

  IF v_order.payment_status IN ('paid', 'partially_refunded', 'refunded')
    OR v_payment.payment_status IN ('captured', 'partially_refunded', 'refunded')
    OR v_transaction.payment_status IN ('captured', 'partially_refunded', 'refunded')
  THEN
    RETURN jsonb_build_object(
      'paymentStatus', v_order.payment_status,
      'duplicate', true
    );
  END IF;

  UPDATE public.store_payments
  SET payment_status = 'authorized',
      signature_verified = true,
      verified_at = now(),
      payment_method = left(coalesce(p_payment_method, ''), 40)
  WHERE id = v_payment.id;

  UPDATE public.store_orders
  SET payment_status = 'authorized'
  WHERE id = v_order.id
    AND payment_status IN ('pending', 'failed');

  RETURN jsonb_build_object('paymentStatus', 'authorized', 'duplicate', false);
END;
$$;

REVOKE ALL ON FUNCTION public.record_store_payment_authorized(text, text, bigint, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_store_payment_authorized(text, text, bigint, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.record_store_payment_failed(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_paise bigint,
  p_currency text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment public.store_payments%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
  v_unresolved integer;
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_order_id uuid;
  v_attempt_id uuid;
BEGIN
  IF p_razorpay_order_id IS NULL
    OR p_razorpay_payment_id IS NULL
    OR p_amount_paise IS NULL
    OR p_currency IS NULL
    OR p_razorpay_order_id !~ '^order_[A-Za-z0-9]+$'
    OR p_razorpay_payment_id !~ '^pay_[A-Za-z0-9]+$'
  THEN
    RAISE EXCEPTION 'Invalid Store failure request.';
  END IF;

  SELECT order_id, payment_attempt_id INTO v_order_id, v_attempt_id
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id;
  IF NOT FOUND OR v_attempt_id IS NULL THEN RETURN false; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_order_id
  FOR UPDATE;

  PERFORM 1
  FROM public.store_payment_attempts
  WHERE id = v_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_payment.order_id <> v_order.id
    OR v_payment.payment_attempt_id <> v_attempt_id
  THEN
    RETURN false;
  END IF;
  IF p_amount_paise <> v_order.total_paise
    OR p_amount_paise <> v_payment.amount_paise
    OR p_currency <> 'INR'
  THEN
    RETURN false;
  END IF;
  IF v_order.payment_status IN ('paid', 'partially_refunded', 'refunded')
    OR v_payment.payment_status IN ('captured', 'partially_refunded', 'refunded')
  THEN
    RETURN true;
  END IF;

  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id
  FOR UPDATE;
  IF FOUND AND v_transaction.payment_id <> v_payment.id THEN
    RETURN false;
  END IF;
  IF FOUND AND v_transaction.payment_status IN (
    'captured', 'partially_refunded', 'refunded'
  ) THEN
    RETURN true;
  END IF;
  IF FOUND AND v_transaction.payment_status = 'authorized' THEN
    RETURN true;
  END IF;
  IF NOT FOUND THEN
    INSERT INTO public.store_payment_transactions (
      payment_id,
      razorpay_payment_id,
      amount_paise,
      currency,
      payment_status,
      signature_verified,
      verified_at
    )
    VALUES (
      v_payment.id,
      p_razorpay_payment_id,
      p_amount_paise,
      p_currency,
      'failed',
      true,
      now()
    );
  ELSE
    UPDATE public.store_payment_transactions
    SET payment_status = CASE
          WHEN payment_status IN ('captured', 'partially_refunded', 'refunded')
            THEN payment_status
          ELSE 'failed'
        END,
        signature_verified = true,
        verified_at = now()
    WHERE id = v_transaction.id;
  END IF;

  UPDATE public.store_payments
  SET payment_status = CASE
        WHEN EXISTS (
          SELECT 1 FROM public.store_payment_transactions
          WHERE payment_id = v_payment.id
            AND payment_status IN ('authorized', 'captured', 'partially_refunded', 'refunded')
    ) THEN 'authorized'
        ELSE 'failed'
      END,
      verified_at = now()
  WHERE id = v_payment.id;

  SELECT count(*) INTO v_unresolved
  FROM public.store_payments
  WHERE order_id = v_order.id
    AND payment_status IN ('created', 'authorized');
  IF v_unresolved = 0 THEN
    UPDATE public.store_orders
    SET payment_status = 'failed'
    WHERE id = v_order.id
      AND payment_status IN ('pending', 'authorized');
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.record_store_payment_failed(text, text, bigint, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_store_payment_failed(text, text, bigint, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.confirm_store_payment_atomic(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_paise bigint,
  p_currency text,
  p_payment_method text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment public.store_payments%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_duplicate_capture boolean := false;
  v_order_id uuid;
  v_attempt_id uuid;
  v_payment_net_captured bigint;
  v_order_net_captured bigint;
BEGIN
  IF p_razorpay_order_id IS NULL
    OR p_razorpay_payment_id IS NULL
    OR p_amount_paise IS NULL
    OR p_currency IS NULL
    OR p_razorpay_order_id !~ '^order_[A-Za-z0-9]+$'
    OR p_razorpay_payment_id !~ '^pay_[A-Za-z0-9]+$'
  THEN
    RAISE EXCEPTION 'Invalid Store capture request.';
  END IF;

  SELECT order_id, payment_attempt_id INTO v_order_id, v_attempt_id
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id;
  IF NOT FOUND OR v_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Payment mapping not found.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_order_id
  FOR UPDATE;

  PERFORM 1
  FROM public.store_payment_attempts
  WHERE id = v_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment attempt mapping not found.'; END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE razorpay_order_id = p_razorpay_order_id
  FOR UPDATE;
  IF NOT FOUND OR v_payment.order_id <> v_order.id
    OR v_payment.payment_attempt_id <> v_attempt_id
  THEN
    RAISE EXCEPTION 'Payment mapping changed during capture.';
  END IF;

  IF p_amount_paise <> v_order.total_paise
    OR p_amount_paise <> v_payment.amount_paise
    OR p_currency <> 'INR'
  THEN
    RAISE EXCEPTION 'Captured payment does not match the Store order.';
  END IF;

  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id
  FOR UPDATE;
  IF FOUND THEN
    IF v_transaction.payment_id <> v_payment.id THEN
      RAISE EXCEPTION 'Payment ID is already associated with another order.';
    END IF;
    IF v_transaction.payment_status IN ('captured', 'partially_refunded', 'refunded') THEN
      RETURN jsonb_build_object(
        'paymentStatus', v_order.payment_status,
        'orderStatus', v_order.order_status,
        'duplicate', true,
        'duplicateCapture', false
      );
    END IF;
    UPDATE public.store_payment_transactions
    SET payment_status = 'captured',
        amount_paise = p_amount_paise,
        currency = p_currency,
        payment_method = left(coalesce(p_payment_method, ''), 40),
        signature_verified = true,
        verified_at = now()
    WHERE id = v_transaction.id;
  ELSE
    INSERT INTO public.store_payment_transactions (
      payment_id,
      razorpay_payment_id,
      amount_paise,
      currency,
      payment_status,
      payment_method,
      signature_verified,
      verified_at
    )
    VALUES (
      v_payment.id,
      p_razorpay_payment_id,
      p_amount_paise,
      p_currency,
      'captured',
      left(coalesce(p_payment_method, ''), 40),
      true,
      now()
    );
  END IF;

  IF v_order.payment_status IN ('paid', 'partially_refunded', 'refunded')
    OR v_payment.payment_status IN ('captured', 'partially_refunded', 'refunded')
  THEN
    v_duplicate_capture := true;
    INSERT INTO public.store_order_events (
      order_id, event_type, previous_status, new_status, event_message, actor_type
    )
    VALUES (
      v_order.id,
      'payment.duplicate_capture',
      v_order.payment_status,
      v_order.payment_status,
      'Additional captured payment requires reconciliation.',
      'system'
    );

    SELECT coalesce(sum(amount_paise - refunded_amount_paise), 0)
    INTO v_payment_net_captured
    FROM public.store_payment_transactions
    WHERE payment_id = v_payment.id
      AND payment_status IN ('captured', 'partially_refunded', 'refunded');

    UPDATE public.store_payments
    SET refunded_amount_paise = least(
          amount_paise,
          greatest(0, amount_paise - v_payment_net_captured)
        ),
        payment_status = CASE
          WHEN v_payment_net_captured = 0 THEN 'refunded'
          WHEN v_payment_net_captured < amount_paise THEN 'partially_refunded'
          ELSE 'captured'
        END
    WHERE id = v_payment.id;

    SELECT coalesce(sum(transaction.amount_paise - transaction.refunded_amount_paise), 0)
    INTO v_order_net_captured
    FROM public.store_payment_transactions AS transaction
    JOIN public.store_payments AS payment ON payment.id = transaction.payment_id
    WHERE payment.order_id = v_order.id
      AND transaction.payment_status IN ('captured', 'partially_refunded', 'refunded');

    v_order.payment_status := CASE
      WHEN v_order_net_captured = 0 THEN 'refunded'
      WHEN v_order_net_captured < v_order.total_paise THEN 'partially_refunded'
      ELSE 'paid'
    END;
    v_order.payment_reconciliation_required := true;
    UPDATE public.store_orders
    SET payment_status = v_order.payment_status,
        payment_reconciliation_required = true
    WHERE id = v_order.id;
  ELSE
    UPDATE public.store_payments
    SET razorpay_payment_id = p_razorpay_payment_id,
        payment_status = 'captured',
        signature_verified = true,
        verified_at = now(),
        payment_method = left(coalesce(p_payment_method, ''), 40)
    WHERE id = v_payment.id;
  END IF;

  IF v_order.payment_status NOT IN ('paid', 'partially_refunded', 'refunded') THEN
    UPDATE public.store_orders
    SET payment_status = 'paid',
        order_status = 'confirmed',
        paid_at = now()
    WHERE id = v_order.id;

    INSERT INTO public.store_order_events (
      order_id, event_type, previous_status, new_status, event_message, actor_type
    )
    VALUES (
      v_order.id,
      'payment.captured',
      'pending_payment',
      'confirmed',
      'Payment was verified and captured.',
      'system'
    );
  END IF;

  RETURN jsonb_build_object(
    'paymentStatus', CASE
      WHEN v_duplicate_capture THEN v_order.payment_status
      ELSE 'paid'
    END,
    'orderStatus', CASE
      WHEN v_duplicate_capture THEN v_order.order_status
      ELSE 'confirmed'
    END,
    'duplicate', v_duplicate_capture,
    'duplicateCapture', v_duplicate_capture
  );
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_store_payment_atomic(text, text, bigint, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_store_payment_atomic(text, text, bigint, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.claim_store_webhook_event(
  p_provider_event_id text,
  p_event_type text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event public.store_webhook_events%ROWTYPE;
  v_inserted_id uuid;
  v_processing_token uuid := gen_random_uuid();
BEGIN
  IF p_provider_event_id IS NULL OR length(p_provider_event_id) NOT BETWEEN 1 AND 120
    OR p_event_type IS NULL
    OR p_event_type NOT IN (
      'payment.authorized',
      'payment.captured',
      'payment.failed',
      'order.paid',
      'refund.processed',
      'refund.failed'
    )
  THEN
    RAISE EXCEPTION 'Invalid Store webhook event.';
  END IF;

  INSERT INTO public.store_webhook_events (
    provider,
    provider_event_id,
    event_type,
    processing_status,
    processing_token,
    processing_started_at,
    processing_attempts
  )
  VALUES (
    'razorpay',
    p_provider_event_id,
    p_event_type,
    'processing',
    v_processing_token,
    now(),
    1
  )
  ON CONFLICT (provider, provider_event_id) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'claimed',
      'processingToken', v_processing_token
    );
  END IF;

  SELECT * INTO v_event
  FROM public.store_webhook_events
  WHERE provider = 'razorpay'
    AND provider_event_id = p_provider_event_id
  FOR UPDATE;

  IF v_event.processing_status = 'processed' THEN
    RETURN jsonb_build_object('status', 'processed');
  END IF;
  IF v_event.processing_status = 'processing'
    AND v_event.processing_started_at > now() - interval '5 minutes'
  THEN
    RETURN jsonb_build_object('status', 'processing');
  END IF;

  UPDATE public.store_webhook_events
  SET processing_status = 'processing',
      event_type = p_event_type,
      processing_token = v_processing_token,
      processing_started_at = now(),
      processing_attempts = processing_attempts + 1,
      last_error_code = NULL,
      received_at = now(),
      processed_at = NULL
  WHERE id = v_event.id;
  RETURN jsonb_build_object(
    'status', 'claimed',
    'processingToken', v_processing_token
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_store_webhook_event(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_store_webhook_event(text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.finish_store_webhook_event(
  p_provider_event_id text,
  p_processing_token uuid,
  p_processing_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_provider_event_id IS NULL
    OR p_processing_token IS NULL
    OR p_processing_status IS NULL
    OR p_processing_status NOT IN ('processed', 'failed')
  THEN
    RAISE EXCEPTION 'Invalid webhook processing status.';
  END IF;

  UPDATE public.store_webhook_events
  SET processing_status = p_processing_status,
      processing_token = NULL,
      processing_started_at = NULL,
      last_error_code = CASE
        WHEN p_processing_status = 'failed' THEN 'retryable_processing_failure'
        ELSE NULL
      END,
      processed_at = CASE WHEN p_processing_status = 'processed' THEN now() ELSE NULL END
  WHERE provider = 'razorpay'
    AND provider_event_id = p_provider_event_id
    AND processing_status = 'processing'
    AND processing_token = p_processing_token;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.finish_store_webhook_event(text, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_store_webhook_event(text, uuid, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.apply_store_refund_atomic(
  p_razorpay_refund_id text,
  p_razorpay_payment_id text,
  p_amount_paise bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_payment public.store_payments%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
  v_refund public.store_refunds%ROWTYPE;
  v_payment_net_captured bigint;
  v_order_net_captured bigint;
  v_payment_id uuid;
  v_order_id uuid;
  v_attempt_id uuid;
BEGIN
  IF p_razorpay_refund_id IS NULL
    OR p_razorpay_refund_id !~ '^rfnd_[A-Za-z0-9]+$'
    OR p_razorpay_payment_id IS NULL
    OR p_razorpay_payment_id !~ '^pay_[A-Za-z0-9]+$'
    OR p_amount_paise IS NULL
    OR p_amount_paise <= 0
  THEN
    RAISE EXCEPTION 'Invalid Store refund.';
  END IF;

  SELECT payment_id INTO v_payment_id
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund payment mapping not found.';
  END IF;

  SELECT order_id, payment_attempt_id INTO v_order_id, v_attempt_id
  FROM public.store_payments
  WHERE id = v_payment_id;
  IF NOT FOUND OR v_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Refund payment mapping not found.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_order_id
  FOR UPDATE;

  PERFORM 1
  FROM public.store_payment_attempts
  WHERE id = v_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund payment attempt mapping not found.';
  END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE id = v_payment_id
  FOR UPDATE;
  IF NOT FOUND OR v_payment.order_id <> v_order.id
    OR v_payment.payment_attempt_id <> v_attempt_id
  THEN
    RAISE EXCEPTION 'Refund payment mapping changed.';
  END IF;

  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id
  FOR UPDATE;
  IF NOT FOUND
    OR v_transaction.payment_id <> v_payment.id
    OR v_transaction.payment_status NOT IN ('captured', 'partially_refunded', 'refunded')
  THEN
    RAISE EXCEPTION 'Refund payment mapping not found.';
  END IF;

  SELECT * INTO v_refund
  FROM public.store_refunds
  WHERE razorpay_refund_id = p_razorpay_refund_id;
  IF FOUND THEN
    IF v_refund.payment_transaction_id <> v_transaction.id OR
      v_refund.amount_paise <> p_amount_paise
    THEN
      RAISE EXCEPTION 'Refund event conflicts with an existing record.';
    END IF;
    IF v_refund.refund_status = 'processed' THEN
      RETURN jsonb_build_object('duplicate', true, 'paymentStatus', v_order.payment_status);
    END IF;
  END IF;

  IF p_amount_paise > v_transaction.amount_paise - v_transaction.refunded_amount_paise THEN
    RAISE EXCEPTION 'Refund amount exceeds the remaining captured amount.';
  END IF;

  IF v_refund.id IS NULL THEN
    INSERT INTO public.store_refunds (
      payment_id,
      payment_transaction_id,
      razorpay_refund_id,
      amount_paise,
      currency,
      refund_status,
      processed_at
    )
    VALUES (
      v_payment.id,
      v_transaction.id,
      p_razorpay_refund_id,
      p_amount_paise,
      'INR',
      'processed',
      now()
    );
  ELSE
    UPDATE public.store_refunds
    SET refund_status = 'processed',
        processed_at = now()
    WHERE id = v_refund.id
      AND refund_status = 'failed';
  END IF;

  UPDATE public.store_payment_transactions
  SET refunded_amount_paise = refunded_amount_paise + p_amount_paise,
      payment_status = CASE
        WHEN refunded_amount_paise + p_amount_paise = amount_paise THEN 'refunded'
        ELSE 'partially_refunded'
      END
  WHERE id = v_transaction.id;

  SELECT coalesce(sum(amount_paise - refunded_amount_paise), 0)
  INTO v_payment_net_captured
  FROM public.store_payment_transactions
  WHERE payment_id = v_payment.id
    AND payment_status IN ('captured', 'partially_refunded', 'refunded');

  UPDATE public.store_payments
  SET refunded_amount_paise = least(
        amount_paise,
        greatest(0, amount_paise - v_payment_net_captured)
      ),
      payment_status = CASE
        WHEN v_payment_net_captured = 0 THEN 'refunded'
        WHEN v_payment_net_captured < amount_paise THEN 'partially_refunded'
        WHEN payment_status IN ('captured', 'partially_refunded', 'refunded') THEN 'captured'
        ELSE payment_status
      END
  WHERE id = v_payment.id;

  SELECT coalesce(sum(transaction.amount_paise - transaction.refunded_amount_paise), 0)
  INTO v_order_net_captured
  FROM public.store_payment_transactions AS transaction
  JOIN public.store_payments AS payment ON payment.id = transaction.payment_id
  WHERE payment.order_id = v_order.id
    AND transaction.payment_status IN ('captured', 'partially_refunded', 'refunded');

  UPDATE public.store_orders
  SET payment_status = CASE
        WHEN v_order_net_captured = 0 THEN 'refunded'
        WHEN v_order_net_captured < total_paise THEN 'partially_refunded'
        ELSE 'paid'
      END
  WHERE id = v_order.id;

  INSERT INTO public.store_order_events (
    order_id, event_type, previous_status, new_status, event_message, actor_type
  )
  VALUES (
    v_order.id,
    'refund.processed',
    v_order.payment_status,
    CASE
      WHEN v_order_net_captured = 0 THEN 'refunded'
      WHEN v_order_net_captured < v_order.total_paise THEN 'partially_refunded'
      ELSE 'paid'
    END,
    'A provider refund was verified and reconciled.',
    'webhook'
  );

  RETURN jsonb_build_object(
    'duplicate', false,
    'paymentStatus',
    CASE
      WHEN v_order_net_captured = 0 THEN 'refunded'
      WHEN v_order_net_captured < v_order.total_paise THEN 'partially_refunded'
      ELSE 'paid'
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_store_refund_atomic(text, text, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_store_refund_atomic(text, text, bigint)
  TO service_role;

CREATE OR REPLACE FUNCTION public.record_store_refund_failed(
  p_razorpay_refund_id text,
  p_razorpay_payment_id text,
  p_amount_paise bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_payment public.store_payments%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
  v_existing_refund public.store_refunds%ROWTYPE;
  v_payment_id uuid;
  v_order_id uuid;
  v_attempt_id uuid;
BEGIN
  IF p_razorpay_refund_id IS NULL
    OR p_razorpay_refund_id !~ '^rfnd_[A-Za-z0-9]+$'
    OR p_razorpay_payment_id IS NULL
    OR p_razorpay_payment_id !~ '^pay_[A-Za-z0-9]+$'
    OR p_amount_paise IS NULL
    OR p_amount_paise <= 0
  THEN
    RAISE EXCEPTION 'Invalid Store refund failure.';
  END IF;

  SELECT payment_id INTO v_payment_id
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund payment mapping not found.';
  END IF;

  SELECT order_id, payment_attempt_id INTO v_order_id, v_attempt_id
  FROM public.store_payments
  WHERE id = v_payment_id;
  IF NOT FOUND OR v_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Refund payment mapping not found.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_order_id
  FOR UPDATE;

  PERFORM 1
  FROM public.store_payment_attempts
  WHERE id = v_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund payment attempt mapping not found.';
  END IF;

  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE id = v_payment_id
  FOR UPDATE;
  IF NOT FOUND OR v_payment.order_id <> v_order.id
    OR v_payment.payment_attempt_id <> v_attempt_id
  THEN
    RAISE EXCEPTION 'Refund payment mapping changed.';
  END IF;

  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE razorpay_payment_id = p_razorpay_payment_id
  FOR UPDATE;
  IF NOT FOUND OR v_transaction.payment_id <> v_payment.id
    OR v_transaction.payment_status NOT IN ('captured', 'partially_refunded', 'refunded')
  THEN
    RAISE EXCEPTION 'Refund payment mapping not found.';
  END IF;

  SELECT * INTO v_existing_refund
  FROM public.store_refunds
  WHERE razorpay_refund_id = p_razorpay_refund_id;
  IF FOUND THEN
    IF v_existing_refund.payment_transaction_id <> v_transaction.id
      OR v_existing_refund.amount_paise <> p_amount_paise
    THEN
      RAISE EXCEPTION 'Refund event conflicts with an existing record.';
    END IF;
    RETURN jsonb_build_object(
      'duplicate', true,
      'paymentStatus', v_order.payment_status
    );
  END IF;

  IF p_amount_paise > v_transaction.amount_paise - v_transaction.refunded_amount_paise THEN
    RAISE EXCEPTION 'Refund amount exceeds the remaining captured amount.';
  END IF;

  INSERT INTO public.store_refunds (
    payment_id,
    payment_transaction_id,
    razorpay_refund_id,
    amount_paise,
    currency,
    refund_status,
    processed_at
  )
  VALUES (
    v_payment.id,
    v_transaction.id,
    p_razorpay_refund_id,
    p_amount_paise,
    'INR',
    'failed',
    NULL
  );

  INSERT INTO public.store_order_events (
    order_id, event_type, previous_status, new_status, event_message, actor_type
  )
  VALUES (
    v_order.id,
    'refund.failed',
    v_order.payment_status,
    v_order.payment_status,
    'A provider refund failed and no refund amount was applied.',
    'webhook'
  );

  RETURN jsonb_build_object(
    'duplicate', false,
    'paymentStatus', v_order.payment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_store_refund_failed(text, text, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_store_refund_failed(text, text, bigint)
  TO service_role;

REVOKE ALL ON FUNCTION public.prevent_store_order_snapshot_changes()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_store_order_item_mutation()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_store_order_item_insert()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_fulfilment_after_store_refund()
  FROM PUBLIC, anon, authenticated;

COMMIT;
