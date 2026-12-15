BEGIN;

DO $$
BEGIN
  IF to_regclass('public.store_orders') IS NULL
     OR to_regclass('public.store_order_items') IS NULL
     OR to_regclass('public.store_payment_attempts') IS NULL
     OR to_regclass('public.store_notification_outbox') IS NULL
     OR to_regclass('public.store_customer_documents') IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'store_orders'
         AND column_name = 'customer_access_token_hash'
     )
  THEN
    RAISE EXCEPTION 'Promotional coupons require the secure Store checkout and customer notification schema.';
  END IF;
END;
$$;

CREATE TABLE public.store_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (
    code = btrim(code)
    AND code ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
  ),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
  discount_type text NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value bigint NOT NULL CHECK (discount_value > 0),
  status text NOT NULL DEFAULT 'inactive' CHECK (status IN ('active', 'inactive')),
  starts_at timestamptz,
  expires_at timestamptz,
  minimum_order_paise bigint CHECK (minimum_order_paise IS NULL OR minimum_order_paise > 0),
  maximum_discount_paise bigint CHECK (maximum_discount_paise IS NULL OR maximum_discount_paise > 0),
  maximum_redemptions integer CHECK (maximum_redemptions IS NULL OR maximum_redemptions > 0),
  maximum_redemptions_per_customer integer
    CHECK (maximum_redemptions_per_customer IS NULL OR maximum_redemptions_per_customer > 0),
  all_products boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at IS NULL OR starts_at IS NULL OR expires_at > starts_at),
  CHECK (
    (discount_type = 'percentage' AND discount_value BETWEEN 1 AND 10000)
    OR (discount_type = 'fixed' AND discount_value BETWEEN 1 AND 2147483647)
  )
);

CREATE UNIQUE INDEX store_coupons_code_ci_unique
  ON public.store_coupons (lower(code));

CREATE TABLE public.store_coupon_products (
  coupon_id uuid NOT NULL REFERENCES public.store_coupons(id) ON DELETE CASCADE,
  product_id text NOT NULL CHECK (length(btrim(product_id)) BETWEEN 1 AND 200),
  PRIMARY KEY (coupon_id, product_id)
);

CREATE TABLE public.store_coupon_categories (
  coupon_id uuid NOT NULL REFERENCES public.store_coupons(id) ON DELETE CASCADE,
  category_id text NOT NULL CHECK (length(btrim(category_id)) BETWEEN 1 AND 100),
  PRIMARY KEY (coupon_id, category_id)
);

CREATE TABLE public.store_coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.store_coupons(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL UNIQUE REFERENCES public.store_orders(id) ON DELETE RESTRICT,
  customer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_email_hash text CHECK (
    customer_email_hash IS NULL OR customer_email_hash ~ '^[0-9a-f]{64}$'
  ),
  status text NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'redeemed', 'released')),
  discount_paise bigint NOT NULL CHECK (discount_paise >= 0),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  redeemed_at timestamptz,
  released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'reserved' AND redeemed_at IS NULL AND released_at IS NULL)
    OR (status = 'redeemed' AND expires_at IS NULL AND redeemed_at IS NOT NULL AND released_at IS NULL)
    OR (status = 'released' AND expires_at IS NULL AND released_at IS NOT NULL)
  ),
  CHECK (status <> 'reserved' OR discount_paise > 0)
);

CREATE INDEX store_coupon_redemptions_coupon_status_idx
  ON public.store_coupon_redemptions(coupon_id, status, expires_at);
CREATE INDEX store_coupon_redemptions_customer_idx
  ON public.store_coupon_redemptions(coupon_id, customer_user_id, status);
CREATE INDEX store_coupon_redemptions_email_idx
  ON public.store_coupon_redemptions(coupon_id, customer_email_hash, status);

CREATE TABLE public.store_coupon_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid REFERENCES public.store_coupons(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('created', 'updated')),
  before_snapshot jsonb,
  after_snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX store_coupon_audit_coupon_idx
  ON public.store_coupon_audit(coupon_id, created_at DESC);

ALTER TABLE public.store_orders
  ADD COLUMN coupon_id uuid REFERENCES public.store_coupons(id) ON DELETE RESTRICT,
  ADD COLUMN coupon_code text,
  ADD COLUMN coupon_discount_type text,
  ADD COLUMN coupon_discount_value bigint;

ALTER TABLE public.store_orders
  DROP CONSTRAINT store_orders_total_paise_check,
  ADD CONSTRAINT store_orders_total_paise_nonnegative_check CHECK (total_paise >= 0),
  DROP CONSTRAINT store_orders_payment_status_check,
  ADD CONSTRAINT store_orders_payment_status_coupon_check
    CHECK (payment_status IN (
      'pending', 'authorized', 'paid', 'failed',
      'partially_refunded', 'refunded', 'free'
    )),
  ADD CONSTRAINT store_orders_coupon_snapshot_check CHECK (
    (coupon_id IS NULL AND coupon_code IS NULL
      AND coupon_discount_type IS NULL AND coupon_discount_value IS NULL)
    OR (coupon_id IS NOT NULL AND coupon_code IS NOT NULL
      AND coupon_discount_type IN ('percentage', 'fixed')
      AND coupon_discount_value > 0)
  );

ALTER TABLE public.store_checkout_rate_limits
  DROP CONSTRAINT store_checkout_rate_limits_scope_check,
  ADD CONSTRAINT store_checkout_rate_limits_scope_check
    CHECK (scope IN (
      'create-order', 'verify-payment', 'order-status',
      'coupon-validate', 'coupon-admin'
    ));

ALTER TABLE public.store_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_coupon_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_coupon_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_coupon_audit ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.store_coupons,
  public.store_coupon_products,
  public.store_coupon_categories,
  public.store_coupon_redemptions,
  public.store_coupon_audit
FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.touch_store_coupon_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER store_coupons_updated_at
BEFORE UPDATE ON public.store_coupons
FOR EACH ROW EXECUTE FUNCTION public.touch_store_coupon_updated_at();

CREATE TRIGGER store_coupon_redemptions_updated_at
BEFORE UPDATE ON public.store_coupon_redemptions
FOR EACH ROW EXECUTE FUNCTION public.touch_store_coupon_updated_at();

CREATE OR REPLACE FUNCTION public.prevent_store_coupon_snapshot_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF ROW(
    OLD.coupon_id, OLD.coupon_code, OLD.coupon_discount_type, OLD.coupon_discount_value
  ) IS DISTINCT FROM ROW(
    NEW.coupon_id, NEW.coupon_code, NEW.coupon_discount_type, NEW.coupon_discount_value
  ) THEN
    RAISE EXCEPTION 'Store coupon order snapshots are immutable.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER store_orders_coupon_snapshot_immutable
BEFORE UPDATE OF coupon_id, coupon_code, coupon_discount_type, coupon_discount_value
ON public.store_orders
FOR EACH ROW EXECUTE FUNCTION public.prevent_store_coupon_snapshot_changes();

CREATE OR REPLACE FUNCTION public.finish_store_coupon_redemption_on_order_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.payment_status IN ('paid', 'free')
     AND OLD.payment_status IS DISTINCT FROM NEW.payment_status
  THEN
    UPDATE public.store_coupon_redemptions
    SET status = 'redeemed',
        expires_at = NULL,
        redeemed_at = now()
    WHERE order_id = NEW.id
      AND status = 'reserved';
  END IF;

  IF NEW.order_status = 'cancelled'
     AND OLD.order_status IS DISTINCT FROM NEW.order_status
  THEN
    UPDATE public.store_coupon_redemptions
    SET status = 'released',
        expires_at = NULL,
        released_at = now()
    WHERE order_id = NEW.id
      AND status = 'reserved'
      AND NOT EXISTS (
        SELECT 1
        FROM public.store_payment_attempts AS attempt
        WHERE attempt.order_id = NEW.id
          AND attempt.state IN ('creating', 'provider_order_created', 'reconciliation_required')
      );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.finish_store_coupon_redemption_on_order_change()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER store_orders_coupon_redemption_state
AFTER UPDATE OF payment_status, order_status ON public.store_orders
FOR EACH ROW EXECUTE FUNCTION public.finish_store_coupon_redemption_on_order_change();

CREATE OR REPLACE FUNCTION public.sync_store_coupon_reservation_payment_attempt()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.state IN ('creating', 'provider_order_created', 'reconciliation_required') THEN
    UPDATE public.store_coupon_redemptions
    SET expires_at = NULL
    WHERE order_id = NEW.order_id
      AND status = 'reserved';
  ELSIF NEW.state = 'failed'
     AND NEW.razorpay_order_id IS NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.store_payments
       WHERE payment_attempt_id = NEW.id
     )
  THEN
    UPDATE public.store_coupon_redemptions
    SET expires_at = now() + interval '2 hours'
    WHERE order_id = NEW.order_id
      AND status = 'reserved'
      AND expires_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_store_coupon_reservation_payment_attempt()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER store_coupon_payment_attempt_reservation
AFTER INSERT OR UPDATE ON public.store_payment_attempts
FOR EACH ROW EXECUTE FUNCTION public.sync_store_coupon_reservation_payment_attempt();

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
    OR p_scope NOT IN (
      'create-order', 'verify-payment', 'order-status',
      'coupon-validate', 'coupon-admin'
    )
    OR p_key_hash !~ '^[0-9a-f]{64}$'
    OR p_max_requests NOT BETWEEN 1 AND 100
    OR p_window_seconds NOT BETWEEN 1 AND 3600
  THEN
    RAISE EXCEPTION 'Invalid Store rate limit request.';
  END IF;

  INSERT INTO public.store_checkout_rate_limits AS limits (
    scope, key_hash, window_started_at, request_count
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

CREATE OR REPLACE FUNCTION public.evaluate_store_coupon(
  p_code text,
  p_items jsonb,
  p_subtotal_paise bigint,
  p_customer_user_id uuid,
  p_customer_email_hash text,
  p_exclude_order_id uuid,
  p_lock_coupon boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_coupon public.store_coupons%ROWTYPE;
  v_item jsonb;
  v_item_sum bigint := 0;
  v_eligible_paise bigint := 0;
  v_discount_paise bigint := 0;
  v_total_redemptions bigint := 0;
  v_customer_redemptions bigint := 0;
  v_now timestamptz := statement_timestamp();
BEGIN
  IF p_code IS NULL OR length(btrim(p_code)) NOT BETWEEN 3 AND 32
     OR btrim(p_code) !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
  THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_invalid');
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 10
     OR p_subtotal_paise IS NULL OR p_subtotal_paise <= 0
     OR (p_customer_email_hash IS NOT NULL
       AND p_customer_email_hash !~ '^[0-9a-f]{64}$')
  THEN
    RAISE EXCEPTION 'Invalid Store coupon quote request.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR nullif(btrim(coalesce(v_item->>'product_id', '')), '') IS NULL
       OR nullif(btrim(coalesce(v_item->>'category_id', '')), '') IS NULL
       OR coalesce(v_item->>'total_price_paise', '') !~ '^[0-9]+$'
       OR (v_item->>'total_price_paise')::bigint <= 0
    THEN
      RAISE EXCEPTION 'Invalid Store coupon quote item.';
    END IF;
    v_item_sum := v_item_sum + (v_item->>'total_price_paise')::bigint;
  END LOOP;
  IF v_item_sum <> p_subtotal_paise THEN
    RAISE EXCEPTION 'Store coupon quote total mismatch.';
  END IF;

  IF p_lock_coupon THEN
    SELECT * INTO v_coupon
    FROM public.store_coupons
    WHERE lower(code) = lower(btrim(p_code))
    FOR UPDATE;
  ELSE
    SELECT * INTO v_coupon
    FROM public.store_coupons
    WHERE lower(code) = lower(btrim(p_code));
  END IF;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_invalid');
  END IF;
  IF v_coupon.status <> 'active' THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_inactive');
  END IF;
  IF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > v_now THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_not_started');
  END IF;
  IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at <= v_now THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_expired');
  END IF;
  IF v_coupon.minimum_order_paise IS NOT NULL
     AND p_subtotal_paise < v_coupon.minimum_order_paise
  THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_minimum_not_met');
  END IF;

  SELECT coalesce(sum((item->>'total_price_paise')::bigint), 0)
  INTO v_eligible_paise
  FROM jsonb_array_elements(p_items) AS entries(item)
  WHERE v_coupon.all_products
     OR EXISTS (
       SELECT 1
       FROM public.store_coupon_products AS eligible_product
       WHERE eligible_product.coupon_id = v_coupon.id
         AND eligible_product.product_id = item->>'product_id'
     )
     OR EXISTS (
       SELECT 1
       FROM public.store_coupon_categories AS eligible_category
       WHERE eligible_category.coupon_id = v_coupon.id
         AND eligible_category.category_id = item->>'category_id'
     );
  IF v_eligible_paise <= 0 THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_ineligible');
  END IF;

  IF p_lock_coupon THEN
    UPDATE public.store_coupon_redemptions
    SET status = 'released',
        expires_at = NULL,
        released_at = v_now
    WHERE coupon_id = v_coupon.id
      AND status = 'reserved'
      AND expires_at <= v_now
      AND NOT EXISTS (
        SELECT 1
        FROM public.store_payment_attempts AS attempt
        WHERE attempt.order_id = store_coupon_redemptions.order_id
          AND attempt.state IN ('creating', 'provider_order_created', 'reconciliation_required')
      );
  END IF;

  SELECT count(*) INTO v_total_redemptions
  FROM public.store_coupon_redemptions AS redemption
  WHERE redemption.coupon_id = v_coupon.id
    AND redemption.status IN ('reserved', 'redeemed')
    AND (
      redemption.status = 'redeemed'
      OR redemption.expires_at IS NULL
      OR redemption.expires_at > v_now
      OR EXISTS (
        SELECT 1
        FROM public.store_payment_attempts AS attempt
        WHERE attempt.order_id = redemption.order_id
          AND attempt.state IN ('creating', 'provider_order_created', 'reconciliation_required')
      )
    )
    AND (p_exclude_order_id IS NULL OR redemption.order_id <> p_exclude_order_id);
  IF v_coupon.maximum_redemptions IS NOT NULL
     AND v_total_redemptions >= v_coupon.maximum_redemptions
  THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_redemption_limit');
  END IF;

  IF v_coupon.maximum_redemptions_per_customer IS NOT NULL THEN
    IF p_customer_user_id IS NULL AND p_customer_email_hash IS NULL THEN
      RETURN jsonb_build_object('valid', false, 'code', 'coupon_identity_required');
    END IF;
    SELECT count(*) INTO v_customer_redemptions
    FROM public.store_coupon_redemptions AS redemption
    WHERE redemption.coupon_id = v_coupon.id
      AND redemption.status IN ('reserved', 'redeemed')
      AND (
        redemption.status = 'redeemed'
        OR redemption.expires_at IS NULL
        OR redemption.expires_at > v_now
        OR EXISTS (
          SELECT 1
          FROM public.store_payment_attempts AS attempt
          WHERE attempt.order_id = redemption.order_id
            AND attempt.state IN ('creating', 'provider_order_created', 'reconciliation_required')
        )
      )
      AND (p_exclude_order_id IS NULL OR redemption.order_id <> p_exclude_order_id)
      AND (
        (p_customer_user_id IS NOT NULL
          AND redemption.customer_user_id = p_customer_user_id)
        OR (p_customer_email_hash IS NOT NULL
          AND redemption.customer_email_hash = p_customer_email_hash)
      );
    IF v_customer_redemptions >= v_coupon.maximum_redemptions_per_customer THEN
      RETURN jsonb_build_object('valid', false, 'code', 'coupon_customer_redemption_limit');
    END IF;
  END IF;

  IF v_coupon.discount_type = 'percentage' THEN
    v_discount_paise :=
      (v_eligible_paise * v_coupon.discount_value + 5000) / 10000;
  ELSE
    v_discount_paise := least(v_eligible_paise, v_coupon.discount_value);
  END IF;
  IF v_coupon.maximum_discount_paise IS NOT NULL THEN
    v_discount_paise := least(v_discount_paise, v_coupon.maximum_discount_paise);
  END IF;
  v_discount_paise := least(greatest(v_discount_paise, 0), v_eligible_paise);
  IF v_discount_paise = 0 THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_discount_too_small');
  END IF;
  IF p_subtotal_paise - v_discount_paise BETWEEN 1 AND 99 THEN
    RETURN jsonb_build_object('valid', false, 'code', 'coupon_payable_below_minimum');
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'couponId', v_coupon.id,
    'code', v_coupon.code,
    'name', v_coupon.name,
    'discountType', v_coupon.discount_type,
    'discountValue', v_coupon.discount_value,
    'eligibleSubtotalPaise', v_eligible_paise,
    'subtotalPaise', p_subtotal_paise,
    'discountPaise', v_discount_paise,
    'totalPaise', greatest(0, p_subtotal_paise - v_discount_paise)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_store_coupon(
  text, jsonb, bigint, uuid, text, uuid, boolean
) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.quote_store_coupon(
  p_code text,
  p_items jsonb,
  p_subtotal_paise bigint,
  p_customer_user_id uuid DEFAULT NULL,
  p_customer_email_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.evaluate_store_coupon(
    p_code, p_items, p_subtotal_paise,
    p_customer_user_id, p_customer_email_hash, NULL, false
  );
$$;

REVOKE ALL ON FUNCTION public.quote_store_coupon(text, jsonb, bigint, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_store_coupon(text, jsonb, bigint, uuid, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.create_store_coupon_order_atomic(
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
  p_coupon_code text,
  p_customer_user_id uuid,
  p_customer_email_hash text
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
  v_quote jsonb;
  v_coupon_id uuid;
  v_discount_paise bigint := 0;
  v_total_paise bigint;
  v_created boolean := false;
  v_code text := nullif(btrim(coalesce(p_coupon_code, '')), '');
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
    OR p_items IS NULL OR jsonb_typeof(p_items) <> 'array'
    OR (v_code IS NOT NULL AND (
      length(v_code) NOT BETWEEN 3 AND 32
      OR v_code !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
      OR p_customer_email_hash IS NULL
      OR p_customer_email_hash !~ '^[0-9a-f]{64}$'
    ))
  THEN
    RAISE EXCEPTION 'Invalid Store coupon order request.';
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
      'paymentStatus', v_order.payment_status,
      'orderStatus', v_order.order_status,
      'couponCode', v_order.coupon_code,
      'subtotalPaise', v_order.subtotal_paise,
      'discountPaise', v_order.discount_paise,
      'totalPaise', v_order.total_paise
    );
  END IF;

  SELECT count(*) INTO v_item_count FROM jsonb_array_elements(p_items);
  IF v_item_count < 1 OR v_item_count > 10 THEN
    RAISE EXCEPTION 'Invalid Store order items.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR coalesce(v_item->>'quantity', '') !~ '^[0-9]+$'
       OR coalesce(v_item->>'unit_price_paise', '') !~ '^[0-9]+$'
       OR coalesce(v_item->>'total_price_paise', '') !~ '^[0-9]+$'
       OR nullif(btrim(coalesce(v_item->>'product_id', '')), '') IS NULL
       OR nullif(btrim(coalesce(v_item->>'product_slug', '')), '') IS NULL
       OR nullif(btrim(coalesce(v_item->>'product_name', '')), '') IS NULL
       OR nullif(btrim(coalesce(v_item->>'category_id', '')), '') IS NULL
       OR jsonb_typeof(v_item->'configuration') IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_item->'selected_addons') IS DISTINCT FROM 'array'
       OR jsonb_typeof(v_item->'pricing_breakdown') IS DISTINCT FROM 'object'
       OR coalesce(v_item->>'delivery_speed', '') NOT IN ('standard', 'priority')
    THEN
      RAISE EXCEPTION 'Invalid Store order item snapshot.';
    END IF;
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price_paise')::bigint;
    v_total_price := (v_item->>'total_price_paise')::bigint;
    IF v_quantity <> 1 OR v_unit_price <= 0
       OR v_total_price <> v_unit_price * v_quantity
    THEN
      RAISE EXCEPTION 'Invalid Store order item price.';
    END IF;
    v_item_sum := v_item_sum + v_total_price;
  END LOOP;
  IF v_item_sum <> p_subtotal_paise THEN
    RAISE EXCEPTION 'Store order item totals do not match the subtotal.';
  END IF;

  IF v_code IS NOT NULL THEN
    v_quote := public.evaluate_store_coupon(
      v_code,
      (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'product_id', item->>'product_id',
        'category_id', item->>'category_id',
        'total_price_paise', item->>'total_price_paise'
      )), '[]'::jsonb) FROM jsonb_array_elements(p_items) AS rows(item)),
      p_subtotal_paise,
      p_customer_user_id,
      p_customer_email_hash,
      NULL,
      true
    );
    IF coalesce((v_quote->>'valid')::boolean, false) IS NOT TRUE THEN
      RETURN jsonb_build_object(
        'created', false,
        'couponError', coalesce(v_quote->>'code', 'coupon_invalid')
      );
    END IF;
    v_coupon_id := (v_quote->>'couponId')::uuid;
    v_discount_paise := (v_quote->>'discountPaise')::bigint;
  END IF;

  v_total_paise := p_subtotal_paise - v_discount_paise;
  IF v_total_paise < 0 OR v_discount_paise > p_subtotal_paise THEN
    RAISE EXCEPTION 'Invalid Store coupon discount.';
  END IF;

  INSERT INTO public.store_orders (
    checkout_idempotency_hash, checkout_request_hash, customer_access_token_hash,
    consent_snapshot, customer_name, customer_email, customer_phone, customer_whatsapp,
    delivery_method, customer_requirements, currency, subtotal_paise, discount_paise,
    tax_paise, total_paise, payment_status, order_status, pricing_version,
    coupon_id, coupon_code, coupon_discount_type, coupon_discount_value
  )
  VALUES (
    p_idempotency_hash, p_request_hash, p_access_token_hash,
    p_consent_snapshot, btrim(p_customer_name), lower(btrim(p_customer_email)),
    p_customer_phone, p_customer_whatsapp, p_delivery_method,
    nullif(btrim(coalesce(p_customer_requirements, '')), ''), 'INR',
    p_subtotal_paise, v_discount_paise, 0, v_total_paise,
    'pending', 'pending_payment', p_pricing_version,
    v_coupon_id,
    CASE WHEN v_coupon_id IS NULL THEN NULL ELSE v_quote->>'code' END,
    CASE WHEN v_coupon_id IS NULL THEN NULL ELSE v_quote->>'discountType' END,
    CASE WHEN v_coupon_id IS NULL THEN NULL ELSE (v_quote->>'discountValue')::bigint END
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
      'paymentStatus', v_order.payment_status,
      'orderStatus', v_order.order_status,
      'couponCode', v_order.coupon_code,
      'subtotalPaise', v_order.subtotal_paise,
      'discountPaise', v_order.discount_paise,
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
    INSERT INTO public.store_order_items (
      order_id, product_id, product_slug, product_name, category_id,
      configuration, selected_addons, pricing_breakdown, delivery_speed,
      quantity, unit_price_paise, total_price_paise
    )
    VALUES (
      v_order.id, v_item->>'product_id', v_item->>'product_slug',
      v_item->>'product_name', v_item->>'category_id',
      v_item->'configuration', v_item->'selected_addons',
      v_item->'pricing_breakdown', v_item->>'delivery_speed',
      (v_item->>'quantity')::integer,
      (v_item->>'unit_price_paise')::bigint,
      (v_item->>'total_price_paise')::bigint
    );
  END LOOP;
  PERFORM pg_catalog.set_config('app.store_order_creation_order_id', '', true);

  IF v_coupon_id IS NOT NULL THEN
    INSERT INTO public.store_coupon_redemptions (
      coupon_id, order_id, customer_user_id, customer_email_hash,
      status, discount_paise, expires_at
    )
    VALUES (
      v_coupon_id, v_order.id, p_customer_user_id, p_customer_email_hash,
      'reserved', v_discount_paise, now() + interval '2 hours'
    );
  END IF;

  INSERT INTO public.store_order_events(
    order_id, event_type, new_status, event_message, actor_type
  )
  VALUES (
    v_order.id, 'order.created', 'pending_payment', 'Store order created.', 'system'
  );

  RETURN jsonb_build_object(
    'created', v_created,
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'paymentStatus', v_order.payment_status,
    'orderStatus', v_order.order_status,
    'couponCode', v_order.coupon_code,
    'subtotalPaise', v_order.subtotal_paise,
    'discountPaise', v_order.discount_paise,
    'totalPaise', v_order.total_paise
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_store_coupon_order_atomic(
  text, text, text, text, text, text, text, text, text, jsonb, jsonb, text,
  bigint, text, uuid, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_store_coupon_order_atomic(
  text, text, text, text, text, text, text, text, text, jsonb, jsonb, text,
  bigint, text, uuid, text
) TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_store_coupon_order(
  p_order_number text,
  p_access_token_hash text,
  p_request_hash text,
  p_customer_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_redemption public.store_coupon_redemptions%ROWTYPE;
  v_coupon public.store_coupons%ROWTYPE;
  v_items jsonb;
  v_quote jsonb;
  v_active_payment_attempt boolean;
  v_now timestamptz := statement_timestamp();
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_access_token_hash IS NULL OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     OR p_request_hash IS NULL OR p_request_hash !~ '^[0-9a-f]{64}$'
  THEN RAISE EXCEPTION 'Invalid Store coupon confirmation request.'; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash
  FOR UPDATE;
  IF NOT FOUND OR v_order.checkout_request_hash <> p_request_hash
  THEN RAISE EXCEPTION 'Store order not found.'; END IF;

  IF v_order.coupon_id IS NULL THEN
    RETURN jsonb_build_object(
      'valid', true, 'couponApplied', false,
      'totalPaise', v_order.total_paise,
      'paymentStatus', v_order.payment_status
    );
  END IF;

  IF v_order.payment_status IN ('free', 'paid', 'partially_refunded', 'refunded') THEN
    RETURN jsonb_build_object(
      'valid', true, 'couponApplied', true,
      'totalPaise', v_order.total_paise,
      'paymentStatus', v_order.payment_status,
      'orderStatus', v_order.order_status
    );
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.store_payment_attempts
    WHERE order_id = v_order.id
      AND state IN ('creating', 'provider_order_created', 'reconciliation_required')
  ) INTO v_active_payment_attempt;

  SELECT * INTO v_redemption
  FROM public.store_coupon_redemptions
  WHERE order_id = v_order.id
  FOR UPDATE;
  IF NOT FOUND OR v_redemption.status <> 'reserved'
     OR (
       v_redemption.expires_at IS NOT NULL
       AND v_redemption.expires_at <= v_now
       AND NOT v_active_payment_attempt
     )
  THEN
    IF FOUND AND v_redemption.status = 'reserved' THEN
      UPDATE public.store_coupon_redemptions
      SET status = 'released', expires_at = NULL, released_at = v_now
      WHERE id = v_redemption.id;
    END IF;
    RETURN jsonb_build_object('valid', false, 'couponError', 'coupon_reservation_expired');
  END IF;

  SELECT * INTO v_coupon
  FROM public.store_coupons
  WHERE id = v_order.coupon_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'couponError', 'coupon_invalid');
  END IF;

  IF NOT v_active_payment_attempt THEN
    IF v_coupon.status <> 'active' THEN
      RETURN jsonb_build_object('valid', false, 'couponError', 'coupon_inactive');
    END IF;
    IF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > v_now THEN
      RETURN jsonb_build_object('valid', false, 'couponError', 'coupon_not_started');
    END IF;
    IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at <= v_now THEN
      RETURN jsonb_build_object('valid', false, 'couponError', 'coupon_expired');
    END IF;
    IF v_coupon.code IS DISTINCT FROM v_order.coupon_code
       OR v_coupon.discount_type IS DISTINCT FROM v_order.coupon_discount_type
       OR v_coupon.discount_value IS DISTINCT FROM v_order.coupon_discount_value
    THEN
      RETURN jsonb_build_object('valid', false, 'couponError', 'coupon_changed');
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'product_id', product_id,
      'category_id', category_id,
      'total_price_paise', total_price_paise
    ) ORDER BY created_at, id), '[]'::jsonb)
    INTO v_items
    FROM public.store_order_items
    WHERE order_id = v_order.id;

    v_quote := public.evaluate_store_coupon(
      v_order.coupon_code,
      v_items,
      v_order.subtotal_paise,
      v_redemption.customer_user_id,
      v_redemption.customer_email_hash,
      v_order.id,
      true
    );
    IF coalesce((v_quote->>'valid')::boolean, false) IS NOT TRUE THEN
      UPDATE public.store_coupon_redemptions
      SET status = 'released', expires_at = NULL, released_at = v_now
      WHERE id = v_redemption.id;
      RETURN jsonb_build_object(
        'valid', false,
        'couponError', coalesce(v_quote->>'code', 'coupon_invalid')
      );
    END IF;
    IF (v_quote->>'discountPaise')::bigint <> v_order.discount_paise
       OR (v_quote->>'totalPaise')::bigint <> v_order.total_paise
    THEN
      UPDATE public.store_coupon_redemptions
      SET status = 'released', expires_at = NULL, released_at = v_now
      WHERE id = v_redemption.id;
      RETURN jsonb_build_object('valid', false, 'couponError', 'coupon_changed');
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.store_customer_documents
    WHERE order_id = v_order.id
      AND upload_status IN ('reserved', 'delete_pending')
  ) THEN
    RETURN jsonb_build_object('valid', false, 'couponError', 'documents_pending');
  END IF;

  IF v_order.total_paise = 0 THEN
    UPDATE public.store_orders
    SET payment_status = 'free',
        order_status = 'confirmed'
    WHERE id = v_order.id
      AND payment_status IN ('pending', 'failed')
      AND order_status = 'pending_payment';
    IF NOT FOUND THEN
      RETURN jsonb_build_object('valid', false, 'couponError', 'order_not_confirmable');
    END IF;

    INSERT INTO public.store_order_events(
      order_id, event_type, previous_status, new_status, event_message, actor_type
    )
    VALUES (
      v_order.id, 'coupon.order_confirmed', 'pending_payment', 'confirmed',
      'The order was confirmed with a fully discounted coupon.', 'system'
    )
    ON CONFLICT DO NOTHING;

    IF p_customer_user_id IS NULL THEN
      INSERT INTO public.store_notification_outbox(
        customer_id, order_id, channel, event_type, idempotency_key, payload
      )
      VALUES (
        NULL,
        v_order.id,
        'email',
        'order_confirmation',
        v_order.id::text || ':order_confirmation',
        jsonb_build_object('orderId', v_order.id, 'eventType', 'order_confirmation')
      )
      ON CONFLICT (channel, idempotency_key) DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
      'valid', true, 'couponApplied', true,
      'orderConfirmed', true,
      'paymentStatus', 'free',
      'orderStatus', 'confirmed',
      'totalPaise', 0,
      'orderNumber', v_order.order_number
    );
  END IF;

  UPDATE public.store_coupon_redemptions
  SET expires_at = CASE
    WHEN v_active_payment_attempt THEN NULL
    ELSE v_now + interval '2 hours'
  END
  WHERE id = v_redemption.id
    AND status = 'reserved';

  RETURN jsonb_build_object(
    'valid', true,
    'couponApplied', true,
    'orderConfirmed', false,
    'paymentStatus', v_order.payment_status,
    'totalPaise', v_order.total_paise,
    'orderNumber', v_order.order_number
  );
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_store_coupon_order(text, text, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_store_coupon_order(text, text, text, uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.store_coupon_admin_save(
  p_coupon_id uuid,
  p_code text,
  p_name text,
  p_description text,
  p_discount_type text,
  p_discount_value bigint,
  p_status text,
  p_starts_at timestamptz,
  p_expires_at timestamptz,
  p_minimum_order_paise bigint,
  p_maximum_discount_paise bigint,
  p_maximum_redemptions integer,
  p_maximum_redemptions_per_customer integer,
  p_all_products boolean,
  p_product_ids text[],
  p_category_ids text[],
  p_admin_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_coupon public.store_coupons%ROWTYPE;
  v_before jsonb;
  v_after jsonb;
  v_action text;
BEGIN
  IF p_admin_user_id IS NULL
     OR p_code IS NULL OR length(btrim(p_code)) NOT BETWEEN 3 AND 32
     OR btrim(p_code) !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'
     OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120
     OR length(coalesce(p_description, '')) > 1000
     OR p_discount_type NOT IN ('percentage', 'fixed')
     OR p_discount_value IS NULL
     OR (p_discount_type = 'percentage' AND p_discount_value NOT BETWEEN 1 AND 10000)
     OR (p_discount_type = 'fixed' AND p_discount_value NOT BETWEEN 1 AND 2147483647)
     OR p_status NOT IN ('active', 'inactive')
     OR (p_starts_at IS NOT NULL AND p_expires_at IS NOT NULL AND p_expires_at <= p_starts_at)
     OR (p_minimum_order_paise IS NOT NULL AND p_minimum_order_paise <= 0)
     OR (p_maximum_discount_paise IS NOT NULL AND p_maximum_discount_paise <= 0)
     OR (p_maximum_redemptions IS NOT NULL AND p_maximum_redemptions <= 0)
     OR (p_maximum_redemptions_per_customer IS NOT NULL
       AND p_maximum_redemptions_per_customer <= 0)
     OR p_all_products IS NULL
     OR p_product_ids IS NULL OR cardinality(p_product_ids) > 200
     OR p_category_ids IS NULL OR cardinality(p_category_ids) > 100
     OR EXISTS (
       SELECT 1 FROM unnest(p_product_ids) AS target(product_id)
       WHERE target.product_id IS NULL
         OR length(btrim(target.product_id)) NOT BETWEEN 1 AND 200
     )
     OR EXISTS (
       SELECT 1 FROM unnest(p_category_ids) AS target(category_id)
       WHERE target.category_id IS NULL
         OR length(btrim(target.category_id)) NOT BETWEEN 1 AND 100
     )
     OR (NOT p_all_products AND cardinality(p_product_ids) = 0
       AND cardinality(p_category_ids) = 0)
  THEN
    RAISE EXCEPTION 'Invalid Store coupon configuration.';
  END IF;

  IF p_coupon_id IS NULL THEN
    v_action := 'created';
    INSERT INTO public.store_coupons(
      code, name, description, discount_type, discount_value, status,
      starts_at, expires_at, minimum_order_paise, maximum_discount_paise,
      maximum_redemptions, maximum_redemptions_per_customer, all_products
    )
    VALUES (
      btrim(p_code), btrim(p_name), coalesce(p_description, ''),
      p_discount_type, p_discount_value, p_status,
      p_starts_at, p_expires_at, p_minimum_order_paise, p_maximum_discount_paise,
      p_maximum_redemptions, p_maximum_redemptions_per_customer, p_all_products
    )
    RETURNING * INTO v_coupon;
  ELSE
    v_action := 'updated';
    SELECT * INTO v_coupon
    FROM public.store_coupons
    WHERE id = p_coupon_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Store coupon not found.'; END IF;
    v_before := jsonb_build_object(
      'code', v_coupon.code,
      'name', v_coupon.name,
      'description', v_coupon.description,
      'discountType', v_coupon.discount_type,
      'discountValue', v_coupon.discount_value,
      'status', v_coupon.status,
      'startsAt', v_coupon.starts_at,
      'expiresAt', v_coupon.expires_at,
      'minimumOrderPaise', v_coupon.minimum_order_paise,
      'maximumDiscountPaise', v_coupon.maximum_discount_paise,
      'maximumRedemptions', v_coupon.maximum_redemptions,
      'maximumRedemptionsPerCustomer', v_coupon.maximum_redemptions_per_customer,
      'allProducts', v_coupon.all_products,
      'productIds', (SELECT coalesce(jsonb_agg(product_id ORDER BY product_id), '[]'::jsonb)
        FROM public.store_coupon_products WHERE coupon_id = v_coupon.id),
      'categoryIds', (SELECT coalesce(jsonb_agg(category_id ORDER BY category_id), '[]'::jsonb)
        FROM public.store_coupon_categories WHERE coupon_id = v_coupon.id)
    );
    UPDATE public.store_coupons
    SET code = btrim(p_code),
        name = btrim(p_name),
        description = coalesce(p_description, ''),
        discount_type = p_discount_type,
        discount_value = p_discount_value,
        status = p_status,
        starts_at = p_starts_at,
        expires_at = p_expires_at,
        minimum_order_paise = p_minimum_order_paise,
        maximum_discount_paise = p_maximum_discount_paise,
        maximum_redemptions = p_maximum_redemptions,
        maximum_redemptions_per_customer = p_maximum_redemptions_per_customer,
        all_products = p_all_products
    WHERE id = p_coupon_id
    RETURNING * INTO v_coupon;
    DELETE FROM public.store_coupon_products WHERE coupon_id = v_coupon.id;
    DELETE FROM public.store_coupon_categories WHERE coupon_id = v_coupon.id;
  END IF;

  INSERT INTO public.store_coupon_products(coupon_id, product_id)
  SELECT v_coupon.id, target.product_id
  FROM (SELECT DISTINCT btrim(product_id) AS product_id
    FROM unnest(p_product_ids) AS entries(product_id)) AS target;
  INSERT INTO public.store_coupon_categories(coupon_id, category_id)
  SELECT v_coupon.id, target.category_id
  FROM (SELECT DISTINCT btrim(category_id) AS category_id
    FROM unnest(p_category_ids) AS entries(category_id)) AS target;

  v_after := jsonb_build_object(
    'code', v_coupon.code,
    'name', v_coupon.name,
    'description', v_coupon.description,
    'discountType', v_coupon.discount_type,
    'discountValue', v_coupon.discount_value,
    'status', v_coupon.status,
    'startsAt', v_coupon.starts_at,
    'expiresAt', v_coupon.expires_at,
    'minimumOrderPaise', v_coupon.minimum_order_paise,
    'maximumDiscountPaise', v_coupon.maximum_discount_paise,
    'maximumRedemptions', v_coupon.maximum_redemptions,
    'maximumRedemptionsPerCustomer', v_coupon.maximum_redemptions_per_customer,
    'allProducts', v_coupon.all_products,
    'productIds', (SELECT coalesce(jsonb_agg(product_id ORDER BY product_id), '[]'::jsonb)
      FROM public.store_coupon_products WHERE coupon_id = v_coupon.id),
    'categoryIds', (SELECT coalesce(jsonb_agg(category_id ORDER BY category_id), '[]'::jsonb)
      FROM public.store_coupon_categories WHERE coupon_id = v_coupon.id)
  );
  INSERT INTO public.store_coupon_audit(
    coupon_id, actor_user_id, action, before_snapshot, after_snapshot
  )
  VALUES (v_coupon.id, p_admin_user_id, v_action, v_before, v_after);

  RETURN v_after || jsonb_build_object(
    'id', v_coupon.id,
    'createdAt', v_coupon.created_at,
    'updatedAt', v_coupon.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.store_coupon_admin_save(
  uuid, text, text, text, text, bigint, text, timestamptz, timestamptz,
  bigint, bigint, integer, integer, boolean, text[], text[], uuid
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_coupon_admin_save(
  uuid, text, text, text, text, bigint, text, timestamptz, timestamptz,
  bigint, bigint, integer, integer, boolean, text[], text[], uuid
) TO service_role;

CREATE OR REPLACE FUNCTION public.store_coupon_admin_list(
  p_search text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total bigint;
  v_coupons jsonb;
BEGIN
  IF p_search IS NOT NULL AND length(p_search) > 100
     OR p_status IS NOT NULL AND p_status NOT IN ('active', 'inactive')
     OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset NOT BETWEEN 0 AND 1000000
  THEN RAISE EXCEPTION 'Invalid Store coupon search request.'; END IF;

  SELECT count(*) INTO v_total
  FROM public.store_coupons AS coupon
  WHERE (p_search IS NULL OR coupon.code ILIKE '%' || btrim(p_search) || '%'
       OR coupon.name ILIKE '%' || btrim(p_search) || '%')
    AND (p_status IS NULL OR coupon.status = p_status);

  SELECT coalesce(jsonb_agg(row_data ORDER BY row_data->>'updatedAt' DESC), '[]'::jsonb)
  INTO v_coupons
  FROM (
    SELECT jsonb_build_object(
      'id', coupon.id,
      'code', coupon.code,
      'name', coupon.name,
      'description', coupon.description,
      'discountType', coupon.discount_type,
      'discountValue', coupon.discount_value,
      'status', coupon.status,
      'startsAt', coupon.starts_at,
      'expiresAt', coupon.expires_at,
      'minimumOrderPaise', coupon.minimum_order_paise,
      'maximumDiscountPaise', coupon.maximum_discount_paise,
      'maximumRedemptions', coupon.maximum_redemptions,
      'maximumRedemptionsPerCustomer', coupon.maximum_redemptions_per_customer,
      'allProducts', coupon.all_products,
      'productIds', (SELECT coalesce(jsonb_agg(product_id ORDER BY product_id), '[]'::jsonb)
        FROM public.store_coupon_products WHERE coupon_id = coupon.id),
      'categoryIds', (SELECT coalesce(jsonb_agg(category_id ORDER BY category_id), '[]'::jsonb)
        FROM public.store_coupon_categories WHERE coupon_id = coupon.id),
      'createdAt', coupon.created_at,
      'updatedAt', coupon.updated_at
    ) AS row_data
    FROM public.store_coupons AS coupon
    WHERE (p_search IS NULL OR coupon.code ILIKE '%' || btrim(p_search) || '%'
         OR coupon.name ILIKE '%' || btrim(p_search) || '%')
      AND (p_status IS NULL OR coupon.status = p_status)
    ORDER BY coupon.updated_at DESC, coupon.id
    OFFSET p_offset LIMIT p_limit
  ) AS page;

  RETURN jsonb_build_object(
    'total', v_total, 'limit', p_limit, 'offset', p_offset, 'coupons', v_coupons
  );
END;
$$;

REVOKE ALL ON FUNCTION public.store_coupon_admin_list(text, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_coupon_admin_list(text, text, integer, integer)
  TO service_role;

CREATE OR REPLACE FUNCTION public.store_coupon_admin_redemptions(
  p_coupon_id uuid,
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total bigint;
  v_rows jsonb;
BEGIN
  IF p_coupon_id IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset NOT BETWEEN 0 AND 1000000
  THEN RAISE EXCEPTION 'Invalid Store coupon redemption request.'; END IF;
  SELECT count(*) INTO v_total
  FROM public.store_coupon_redemptions
  WHERE coupon_id = p_coupon_id;
  SELECT coalesce(jsonb_agg(row_data ORDER BY row_data->>'createdAt' DESC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'orderNumber', order_record.order_number,
      'customerEmail', order_record.customer_email,
      'status', redemption.status,
      'discountPaise', redemption.discount_paise,
      'createdAt', redemption.created_at,
      'redeemedAt', redemption.redeemed_at,
      'releasedAt', redemption.released_at
    ) AS row_data
    FROM public.store_coupon_redemptions AS redemption
    JOIN public.store_orders AS order_record ON order_record.id = redemption.order_id
    WHERE redemption.coupon_id = p_coupon_id
    ORDER BY redemption.created_at DESC, redemption.id
    OFFSET p_offset LIMIT p_limit
  ) AS page;
  RETURN jsonb_build_object(
    'total', v_total, 'limit', p_limit, 'offset', p_offset, 'redemptions', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.store_coupon_admin_redemptions(uuid, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_coupon_admin_redemptions(uuid, integer, integer)
  TO service_role;

CREATE OR REPLACE FUNCTION public.store_coupon_admin_statistics(p_coupon_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH redeemed_orders AS (
    SELECT coupon.id AS coupon_id, redemption.order_id, redemption.discount_paise
    FROM public.store_coupon_redemptions AS redemption
    JOIN public.store_coupons AS coupon ON coupon.id = redemption.coupon_id
    WHERE redemption.status = 'redeemed'
      AND (p_coupon_id IS NULL OR coupon.id = p_coupon_id)
  ),
  per_order AS (
    SELECT redeemed.coupon_id, redeemed.order_id, redeemed.discount_paise,
      order_record.subtotal_paise,
      order_record.total_paise,
      order_record.payment_status,
      coalesce(payment_totals.revenue_paise, 0) AS revenue_paise,
      coalesce(payment_totals.refunded_paise, 0) AS refunded_paise,
      coalesce(payment_totals.payment_count, 0) AS payment_count
    FROM redeemed_orders AS redeemed
    JOIN public.store_orders AS order_record ON order_record.id = redeemed.order_id
    LEFT JOIN LATERAL (
      SELECT
        coalesce(sum(transaction.amount_paise - transaction.refunded_amount_paise)
          FILTER (WHERE transaction.payment_status IN (
            'captured', 'partially_refunded', 'refunded'
          )), 0) AS revenue_paise,
        coalesce(sum(transaction.refunded_amount_paise), 0) AS refunded_paise,
        count(*) FILTER (WHERE transaction.payment_status IN (
          'captured', 'partially_refunded', 'refunded'
        )) AS payment_count
      FROM public.store_payments AS payment
      JOIN public.store_payment_transactions AS transaction
        ON transaction.payment_id = payment.id
      WHERE payment.order_id = order_record.id
    ) AS payment_totals ON true
  )
  SELECT jsonb_build_object(
    'redeemedOrders', count(*),
    'discountsGivenPaise', coalesce(sum(discount_paise), 0),
    'originalOrderValuePaise', coalesce(sum(subtotal_paise), 0),
    'actualRevenuePaise', coalesce(sum(revenue_paise), 0),
    'fullyDiscountedOrders', count(*) FILTER (WHERE payment_status = 'free'),
    'razorpayPayments', coalesce(sum(payment_count), 0),
    'refundsPaise', coalesce(sum(refunded_paise), 0)
  )
  FROM per_order;
$$;

REVOKE ALL ON FUNCTION public.store_coupon_admin_statistics(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_coupon_admin_statistics(uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.store_coupon_admin_audit(
  p_coupon_id uuid,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM public.store_coupon_audit
      WHERE p_coupon_id IS NULL OR coupon_id = p_coupon_id),
    'limit', p_limit,
    'offset', p_offset,
    'entries', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'couponId', audit.coupon_id,
        'actorUserId', audit.actor_user_id,
        'action', audit.action,
        'before', audit.before_snapshot,
        'after', audit.after_snapshot,
        'createdAt', audit.created_at
      ) ORDER BY audit.created_at DESC, audit.id)
      FROM (
        SELECT * FROM public.store_coupon_audit
        WHERE p_coupon_id IS NULL OR coupon_id = p_coupon_id
        ORDER BY created_at DESC, id
        OFFSET greatest(p_offset, 0) LIMIT least(greatest(p_limit, 1), 100)
      ) AS audit
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.store_coupon_admin_audit(uuid, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_coupon_admin_audit(uuid, integer, integer)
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
  v_status_events jsonb;
BEGIN
  IF p_order_number IS NULL
     OR p_access_token_hash IS NULL
     OR p_access_token_hash !~ '^[0-9a-f]{64}$'
  THEN RAISE EXCEPTION 'Invalid Store order status request.'; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash;
  IF NOT FOUND THEN RETURN NULL; END IF;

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

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'status', order_event.new_status,
    'createdAt', order_event.created_at
  ) ORDER BY order_event.created_at, order_event.id), '[]'::jsonb)
  INTO v_status_events
  FROM public.store_order_events AS order_event
  WHERE order_event.order_id = v_order.id
    AND order_event.new_status IN (
      'confirmed', 'requirements_received', 'accepted', 'in_progress',
      'ready_for_delivery', 'delivered', 'completed', 'cancelled'
    )
    AND order_event.event_type NOT IN (
      'payment.duplicate_capture', 'refund.processed', 'refund.failed'
    );

  RETURN jsonb_build_object(
    'orderNumber', v_order.order_number,
    'paymentStatus', v_order.payment_status,
    'orderStatus', v_order.order_status,
    'paymentReconciliationRequired', v_order.payment_reconciliation_required,
    'statusEvents', v_status_events,
    'deliveryMethod', v_order.delivery_method,
    'pricingVersion', v_order.pricing_version,
    'subtotalPaise', v_order.subtotal_paise,
    'discountPaise', v_order.discount_paise,
    'couponCode', v_order.coupon_code,
    'couponDiscountType', v_order.coupon_discount_type,
    'couponDiscountValue', v_order.coupon_discount_value,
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
    'paidAt', v_order.paid_at,
    'deliveredAt', v_order.delivered_at,
    'completedAt', v_order.completed_at,
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_store_order_status(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_store_order_status(text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_customer_orders(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 10,
  p_search text DEFAULT NULL,
  p_status text DEFAULT 'all'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_page integer := greatest(p_page, 1);
  v_size integer := least(greatest(p_page_size, 1), 50);
  v_offset integer;
  v_total bigint;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Customer registration required.';
  END IF;
  IF p_status NOT IN (
    'all', 'pending_payment', 'paid', 'free', 'in_progress',
    'ready_for_delivery', 'delivered', 'completed', 'cancelled', 'refunded'
  ) THEN RAISE EXCEPTION 'Invalid order status filter.'; END IF;
  v_offset := (v_page - 1) * v_size;

  SELECT count(*) INTO v_total
  FROM public.store_customer_ownership AS ownership
  JOIN public.store_orders AS order_record ON order_record.id = ownership.order_id
  WHERE ownership.customer_id = v_uid
    AND (p_search IS NULL OR order_record.order_number ILIKE '%' || btrim(p_search) || '%')
    AND (
      p_status = 'all'
      OR (p_status = 'pending_payment' AND order_record.payment_status = 'pending')
      OR (p_status = 'paid' AND order_record.payment_status = 'paid')
      OR (p_status = 'free' AND order_record.payment_status = 'free')
      OR (p_status = 'in_progress' AND order_record.order_status = 'in_progress')
      OR (p_status = 'ready_for_delivery' AND order_record.order_status = 'ready_for_delivery')
      OR (p_status = 'delivered' AND order_record.order_status = 'delivered')
      OR (p_status = 'completed' AND order_record.order_status = 'completed')
      OR (p_status = 'cancelled' AND order_record.order_status = 'cancelled')
      OR (p_status = 'refunded' AND order_record.payment_status IN ('partially_refunded', 'refunded'))
    );

  RETURN jsonb_build_object(
    'total', v_total,
    'page', v_page,
    'pageSize', v_size,
    'orders', coalesce((
      SELECT jsonb_agg(row_to_json(result) ORDER BY result."createdAt" DESC)
      FROM (
        SELECT order_record.order_number AS "orderNumber",
          order_record.created_at AS "createdAt",
          order_record.payment_status AS "paymentStatus",
          order_record.order_status AS "orderStatus",
          order_record.delivered_at AS "deliveredAt",
          order_record.completed_at AS "completedAt",
          order_record.subtotal_paise AS "subtotalPaise",
          order_record.discount_paise AS "discountPaise",
          order_record.coupon_code AS "couponCode",
          order_record.total_paise AS "totalPaise",
          (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'productName', item.product_name,
            'quantity', item.quantity,
            'totalPricePaise', item.total_price_paise
          ) ORDER BY item.created_at), '[]'::jsonb)
          FROM public.store_order_items AS item
          WHERE item.order_id = order_record.id) AS items
        FROM public.store_customer_ownership AS ownership
        JOIN public.store_orders AS order_record ON order_record.id = ownership.order_id
        WHERE ownership.customer_id = v_uid
          AND (p_search IS NULL OR order_record.order_number ILIKE '%' || btrim(p_search) || '%')
          AND (
            p_status = 'all'
            OR (p_status = 'pending_payment' AND order_record.payment_status = 'pending')
            OR (p_status = 'paid' AND order_record.payment_status = 'paid')
            OR (p_status = 'free' AND order_record.payment_status = 'free')
            OR (p_status = 'in_progress' AND order_record.order_status = 'in_progress')
            OR (p_status = 'ready_for_delivery' AND order_record.order_status = 'ready_for_delivery')
            OR (p_status = 'delivered' AND order_record.order_status = 'delivered')
            OR (p_status = 'completed' AND order_record.order_status = 'completed')
            OR (p_status = 'cancelled' AND order_record.order_status = 'cancelled')
            OR (p_status = 'refunded' AND order_record.payment_status IN ('partially_refunded', 'refunded'))
          )
        ORDER BY order_record.created_at DESC
        OFFSET v_offset LIMIT v_size
      ) AS result
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_receipt(p_order_number text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.store_orders%ROWTYPE;
  v_payment public.store_payments%ROWTYPE;
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_refund bigint;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Customer registration required.';
  END IF;
  SELECT order_record.* INTO v_order
  FROM public.store_orders AS order_record
  JOIN public.store_customer_ownership AS ownership
    ON ownership.order_id = order_record.id
  WHERE order_record.order_number = p_order_number
    AND ownership.customer_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Receipt not found.'; END IF;
  IF v_order.payment_status NOT IN ('paid', 'partially_refunded', 'refunded') THEN
    RAISE EXCEPTION 'Receipt is not eligible.';
  END IF;
  SELECT * INTO v_payment
  FROM public.store_payments
  WHERE order_id = v_order.id;
  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE payment_id = v_payment.id
    AND payment_status IN ('captured', 'partially_refunded', 'refunded')
  ORDER BY verified_at ASC NULLS LAST, created_at ASC
  LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Verified payment not found.'; END IF;
  SELECT coalesce(sum(amount_paise), 0) INTO v_refund
  FROM public.store_refunds
  WHERE payment_id = v_payment.id AND refund_status = 'processed';

  RETURN jsonb_build_object(
    'receiptNumber', 'TIA-RCP-' || substr(replace(v_order.id::text, '-', ''), 1, 12),
    'orderNumber', v_order.order_number,
    'customerName', v_order.customer_name,
    'customerEmail', v_order.customer_email,
    'paymentDate', v_transaction.verified_at,
    'paymentReference', v_transaction.razorpay_payment_id,
    'paymentStatus', v_transaction.payment_status,
    'currency', v_order.currency,
    'subtotalPaise', v_order.subtotal_paise,
    'discountPaise', v_order.discount_paise,
    'couponCode', v_order.coupon_code,
    'couponDiscountType', v_order.coupon_discount_type,
    'couponDiscountValue', v_order.coupon_discount_value,
    'taxPaise', v_order.tax_paise,
    'totalPaise', v_order.total_paise,
    'refundedPaise', v_refund,
    'items', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'productName', product_name,
        'quantity', quantity,
        'unitPricePaise', unit_price_paise,
        'totalPricePaise', total_price_paise
      ) ORDER BY created_at), '[]'::jsonb)
      FROM public.store_order_items
      WHERE order_id = v_order.id
    )
  );
END;
$$;

INSERT INTO public.store_coupons (
  code, name, description, discount_type, discount_value,
  status, expires_at, all_products
)
VALUES (
  'Dt2418',
  'Special Offer',
  'A 100% discount for the eligible Career & Resume Services.',
  'percentage',
  10000,
  'active',
  NULL,
  false
)
ON CONFLICT DO NOTHING;

INSERT INTO public.store_coupon_products(coupon_id, product_id)
SELECT coupon.id, product.product_id
FROM public.store_coupons AS coupon
CROSS JOIN (
  VALUES
    ('career-fresher-resume'),
    ('career-linkedin-profile-services'),
    ('career-resume-review-update-services')
) AS product(product_id)
WHERE lower(coupon.code) = lower('Dt2418')
ON CONFLICT DO NOTHING;

INSERT INTO public.store_coupon_audit(
  coupon_id, action, before_snapshot, after_snapshot
)
SELECT coupon.id, 'created', NULL,
  jsonb_build_object(
    'code', coupon.code,
    'name', coupon.name,
    'discountType', coupon.discount_type,
    'discountValue', coupon.discount_value,
    'status', coupon.status,
    'allProducts', coupon.all_products,
    'productIds', jsonb_build_array(
      'career-fresher-resume',
      'career-linkedin-profile-services',
      'career-resume-review-update-services'
    )
  )
FROM public.store_coupons AS coupon
WHERE lower(coupon.code) = lower('Dt2418')
  AND NOT EXISTS (
    SELECT 1 FROM public.store_coupon_audit AS audit
    WHERE audit.coupon_id = coupon.id AND audit.action = 'created'
  );

COMMIT;
