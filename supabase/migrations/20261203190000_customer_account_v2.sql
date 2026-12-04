BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF to_regclass('public.store_orders') IS NULL
     OR to_regclass('public.store_payments') IS NULL
     OR to_regclass('public.store_payment_transactions') IS NULL
     OR to_regclass('public.store_refunds') IS NULL
  THEN
    RAISE EXCEPTION 'Customer Account V2 requires the existing Store V1 schema.';
  END IF;
  IF to_regprocedure('public.get_store_order_status(text,text)') IS NULL THEN
    RAISE EXCEPTION 'Customer Account V2 requires the secure get_store_order_status RPC.';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.customer_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 120),
  mobile_phone text,
  billing_address jsonb NOT NULL DEFAULT '{}'::jsonb,
  notification_preferences jsonb NOT NULL DEFAULT '{
    "emailTransactional": true,
    "whatsappTransactional": false,
    "marketing": false
  }'::jsonb,
  account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'deletion_requested', 'deleted')),
  deletion_requested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.store_customer_ownership (
  order_id uuid PRIMARY KEY REFERENCES public.store_orders(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.customer_profiles(id) ON DELETE RESTRICT,
  claim_method text NOT NULL CHECK (claim_method IN ('checkout_authenticated', 'secure_guest_claim')),
  claimed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS store_customer_ownership_customer_idx
  ON public.store_customer_ownership(customer_id, claimed_at DESC);

CREATE TABLE IF NOT EXISTS public.store_customer_claim_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.store_orders(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.customer_profiles(id) ON DELETE RESTRICT,
  result text NOT NULL CHECK (result IN ('claimed', 'already_claimed_by_same_customer', 'already_claimed_by_other_customer', 'invalid_credentials')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS store_customer_claim_audit_customer_idx
  ON public.store_customer_claim_audit(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.store_notification_preferences (
  customer_id uuid PRIMARY KEY REFERENCES public.customer_profiles(id) ON DELETE CASCADE,
  email_transactional boolean NOT NULL DEFAULT true,
  whatsapp_transactional boolean NOT NULL DEFAULT false,
  marketing_email boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.store_notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.customer_profiles(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.store_orders(id) ON DELETE RESTRICT,
  channel text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  event_type text NOT NULL,
  idempotency_key text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel, idempotency_key)
);

CREATE INDEX IF NOT EXISTS store_notification_outbox_pending_idx
  ON public.store_notification_outbox(status, next_attempt_at, created_at);

CREATE TABLE IF NOT EXISTS public.store_notification_delivery_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id uuid NOT NULL REFERENCES public.store_notification_outbox(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'retry_scheduled')),
  provider_message_id text,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.touch_customer_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_customer_updated_at()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS customer_profiles_updated_at ON public.customer_profiles;
CREATE TRIGGER customer_profiles_updated_at
BEFORE UPDATE ON public.customer_profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_customer_updated_at();

CREATE OR REPLACE FUNCTION public.customer_is_verified()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(
    (SELECT (email_confirmed_at IS NOT NULL)
     FROM auth.users
     WHERE id = auth.uid()),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.customer_is_verified()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_is_verified()
TO authenticated;

CREATE OR REPLACE FUNCTION public.ensure_customer_profile(
  p_full_name text,
  p_mobile_phone text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_full_name, ''));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() THEN
    RAISE EXCEPTION 'Email verification required.';
  END IF;
  IF length(v_name) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid customer name.';
  END IF;
  INSERT INTO public.customer_profiles(id, full_name, mobile_phone)
  VALUES (v_uid, v_name, nullif(btrim(coalesce(p_mobile_phone, '')), ''))
  ON CONFLICT (id) DO UPDATE
  SET full_name = CASE
        WHEN public.customer_profiles.full_name = 'Customer'
          AND EXCLUDED.full_name <> 'Customer' THEN EXCLUDED.full_name
        ELSE public.customer_profiles.full_name
      END,
      mobile_phone = COALESCE(EXCLUDED.mobile_phone, public.customer_profiles.mobile_phone);
  PERFORM public.enqueue_customer_notification(v_uid, 'welcome', 'email',
    jsonb_build_object('eventType', 'welcome'));
  RETURN public.get_customer_profile();
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_profile()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.customer_profiles%ROWTYPE;
  v_user auth.users%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  SELECT * INTO v_profile FROM public.customer_profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO v_user FROM auth.users WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'id', v_uid,
    'fullName', v_profile.full_name,
    'email', v_user.email,
    'mobilePhone', v_profile.mobile_phone,
    'billingAddress', v_profile.billing_address,
    'notificationPreferences', v_profile.notification_preferences,
    'accountStatus', v_profile.account_status,
    'emailVerified', v_user.email_confirmed_at IS NOT NULL,
    'createdAt', v_profile.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_customer_profile(
  p_full_name text,
  p_mobile_phone text DEFAULT NULL,
  p_billing_address jsonb DEFAULT '{}'::jsonb,
  p_notification_preferences jsonb DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_full_name, ''));
  v_address jsonb := coalesce(p_billing_address, '{}'::jsonb);
  v_preferences jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF length(v_name) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid customer name.'; END IF;
  IF v_address <> '{}'::jsonb AND jsonb_typeof(v_address) <> 'object' THEN
    RAISE EXCEPTION 'Invalid billing address.';
  END IF;
  v_preferences := coalesce(p_notification_preferences, '{}'::jsonb);
  IF jsonb_typeof(v_preferences) <> 'object' THEN RAISE EXCEPTION 'Invalid notification preferences.'; END IF;
  IF v_preferences ? 'emailTransactional'
     AND jsonb_typeof(v_preferences->'emailTransactional') <> 'boolean'
  THEN RAISE EXCEPTION 'Invalid notification preferences.'; END IF;
  IF v_preferences ? 'whatsappTransactional'
     AND jsonb_typeof(v_preferences->'whatsappTransactional') <> 'boolean'
  THEN RAISE EXCEPTION 'Invalid notification preferences.'; END IF;
  IF v_preferences ? 'marketing'
     AND jsonb_typeof(v_preferences->'marketing') <> 'boolean'
  THEN RAISE EXCEPTION 'Invalid notification preferences.'; END IF;
  v_preferences := jsonb_build_object(
    'emailTransactional',
      coalesce((v_preferences->>'emailTransactional')::boolean, true),
    'whatsappTransactional',
      coalesce((v_preferences->>'whatsappTransactional')::boolean, false),
    'marketing',
      coalesce((v_preferences->>'marketing')::boolean, false)
  );
  UPDATE public.customer_profiles
  SET full_name = v_name,
      mobile_phone = nullif(btrim(coalesce(p_mobile_phone, '')), ''),
      billing_address = v_address,
      notification_preferences = v_preferences
  WHERE id = v_uid;
  RETURN public.get_customer_profile();
END;
$$;

CREATE OR REPLACE FUNCTION public.link_store_order_to_verified_customer(
  p_order_number text
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.store_orders%ROWTYPE;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() THEN RAISE EXCEPTION 'Email verification required.'; END IF;
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$' THEN
    RAISE EXCEPTION 'Invalid order reference.';
  END IF;
  SELECT * INTO v_order FROM public.store_orders WHERE order_number = p_order_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;

  SELECT coalesce(nullif(btrim(raw_user_meta_data->>'full_name'), ''), 'Customer')
  INTO v_name FROM auth.users WHERE id = v_uid;
  INSERT INTO public.customer_profiles(id, full_name)
  VALUES (v_uid, v_name)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.store_customer_ownership(order_id, customer_id, claim_method)
  VALUES (v_order.id, v_uid, 'checkout_authenticated')
  ON CONFLICT (order_id) DO UPDATE
  SET customer_id = CASE
        WHEN public.store_customer_ownership.customer_id = v_uid
          THEN public.store_customer_ownership.customer_id
        ELSE public.store_customer_ownership.customer_id
      END;

  IF (SELECT customer_id FROM public.store_customer_ownership WHERE order_id = v_order.id) <> v_uid THEN
    RAISE EXCEPTION 'Order belongs to another customer.';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.link_store_order_to_verified_customer(text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_store_order_to_verified_customer(text)
TO authenticated;

CREATE OR REPLACE FUNCTION public.link_store_order_to_verified_customer_service(
  p_order_number text,
  p_customer_id uuid
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_name text;
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_customer_id IS NULL THEN
    RAISE EXCEPTION 'Invalid customer order link.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = p_customer_id AND email_confirmed_at IS NOT NULL
  ) THEN RAISE EXCEPTION 'Customer email is not verified.'; END IF;
  SELECT * INTO v_order FROM public.store_orders WHERE order_number = p_order_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;

  SELECT coalesce(nullif(btrim(raw_user_meta_data->>'full_name'), ''), 'Customer')
  INTO v_name FROM auth.users WHERE id = p_customer_id;
  INSERT INTO public.customer_profiles(id, full_name)
  VALUES (p_customer_id, v_name)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.store_customer_ownership(order_id, customer_id, claim_method)
  VALUES (v_order.id, p_customer_id, 'checkout_authenticated')
  ON CONFLICT (order_id) DO UPDATE
  SET customer_id = public.store_customer_ownership.customer_id;

  IF (SELECT customer_id FROM public.store_customer_ownership WHERE order_id = v_order.id) <> p_customer_id THEN
    RAISE EXCEPTION 'Order belongs to another customer.';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.link_store_order_to_verified_customer_service(text, uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_store_order_to_verified_customer_service(text, uuid)
TO service_role;

CREATE OR REPLACE FUNCTION public.claim_store_order(
  p_order_number text,
  p_access_token text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.store_orders%ROWTYPE;
  v_existing uuid;
  v_token_hash text;
  v_pgcrypto_schema text;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() THEN RAISE EXCEPTION 'Email verification required.'; END IF;
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_access_token IS NULL OR p_access_token !~ '^[A-Za-z0-9_-]{43}$'
  THEN RAISE EXCEPTION 'Invalid claim credentials.'; END IF;

  SELECT n.nspname INTO v_pgcrypto_schema
  FROM pg_catalog.pg_extension e
  JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pgcrypto';
  IF v_pgcrypto_schema IS NULL THEN
    RAISE EXCEPTION 'Secure order claim is unavailable.';
  END IF;
  EXECUTE pg_catalog.format(
    'SELECT pg_catalog.encode(%I.digest($1, $2), ''hex'')',
    v_pgcrypto_schema
  )
  INTO v_token_hash
  USING p_access_token, 'sha256';

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = v_token_hash;
  IF NOT FOUND THEN
    INSERT INTO public.store_customer_claim_audit(order_id, customer_id, result)
    SELECT id, v_uid, 'invalid_credentials'
    FROM public.store_orders
    WHERE order_number = p_order_number;
    RETURN jsonb_build_object('status', 'invalid_credentials');
  END IF;

  SELECT customer_id INTO v_existing
  FROM public.store_customer_ownership
  WHERE order_id = v_order.id;
  IF v_existing IS NOT NULL AND v_existing <> v_uid THEN
    INSERT INTO public.store_customer_claim_audit(order_id, customer_id, result)
    VALUES (v_order.id, v_uid, 'already_claimed_by_other_customer');
    RETURN jsonb_build_object('status', 'already_claimed_by_other_customer');
  END IF;

  SELECT coalesce(nullif(btrim(raw_user_meta_data->>'full_name'), ''), 'Customer')
  INTO v_name FROM auth.users WHERE id = v_uid;
  INSERT INTO public.customer_profiles(id, full_name)
  VALUES (v_uid, v_name)
  ON CONFLICT (id) DO NOTHING;

  IF v_existing = v_uid THEN
    INSERT INTO public.store_customer_claim_audit(order_id, customer_id, result)
    VALUES (v_order.id, v_uid, 'already_claimed_by_same_customer');
    RETURN jsonb_build_object('status', 'already_claimed_by_same_customer');
  END IF;

  INSERT INTO public.store_customer_ownership(order_id, customer_id, claim_method)
  VALUES (v_order.id, v_uid, 'secure_guest_claim')
  ON CONFLICT (order_id) DO NOTHING;

  SELECT customer_id INTO v_existing
  FROM public.store_customer_ownership
  WHERE order_id = v_order.id;
  IF v_existing = v_uid THEN
    INSERT INTO public.store_customer_claim_audit(order_id, customer_id, result)
    VALUES (v_order.id, v_uid, 'claimed');
    RETURN jsonb_build_object('status', 'claimed');
  END IF;

  INSERT INTO public.store_customer_claim_audit(order_id, customer_id, result)
  VALUES (v_order.id, v_uid, 'already_claimed_by_other_customer');
  RETURN jsonb_build_object('status', 'already_claimed_by_other_customer');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_dashboard()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  RETURN jsonb_build_object(
    'profile', public.get_customer_profile(),
    'totals', jsonb_build_object(
      'totalOrders', (SELECT count(*) FROM public.store_customer_ownership WHERE customer_id = v_uid),
      'activeOrders', (
        SELECT count(*) FROM public.store_customer_ownership o
        JOIN public.store_orders x ON x.id = o.order_id
        WHERE o.customer_id = v_uid
          AND x.order_status NOT IN ('completed','cancelled')
          AND x.payment_status NOT IN ('refunded','partially_refunded','failed')
      ),
      'completedOrders', (
        SELECT count(*) FROM public.store_customer_ownership o
        JOIN public.store_orders x ON x.id = o.order_id
        WHERE o.customer_id = v_uid AND x.order_status = 'completed'
      ),
      'closedOrders', (
        SELECT count(*) FROM public.store_customer_ownership o
        JOIN public.store_orders x ON x.id = o.order_id
        WHERE o.customer_id = v_uid
          AND (x.order_status = 'cancelled'
               OR x.payment_status IN ('refunded','partially_refunded','failed'))
      )
    ),
    'recentOrders', (
      SELECT coalesce(jsonb_agg(row_to_json(r) ORDER BY r."createdAt" DESC), '[]'::jsonb)
      FROM (
        SELECT x.order_number AS "orderNumber", x.created_at AS "createdAt",
               x.payment_status AS "paymentStatus", x.order_status AS "orderStatus",
               x.total_paise AS "totalPaise"
        FROM public.store_customer_ownership o
        JOIN public.store_orders x ON x.id = o.order_id
        WHERE o.customer_id = v_uid
        ORDER BY x.created_at DESC
        LIMIT 5
      ) r
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_orders(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 10,
  p_search text DEFAULT NULL,
  p_status text DEFAULT 'all'
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_page integer := greatest(p_page, 1);
  v_size integer := least(greatest(p_page_size, 1), 50);
  v_offset integer;
  v_total bigint;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  v_offset := (v_page - 1) * v_size;
  SELECT count(*) INTO v_total
  FROM public.store_customer_ownership o
  JOIN public.store_orders x ON x.id = o.order_id
  WHERE o.customer_id = v_uid
    AND (p_search IS NULL OR x.order_number ILIKE '%' || btrim(p_search) || '%')
    AND (
      p_status = 'all'
      OR (p_status = 'pending_payment' AND x.payment_status = 'pending')
      OR (p_status = 'paid' AND x.payment_status = 'paid')
      OR (p_status = 'in_progress' AND x.order_status = 'in_progress')
      OR (p_status = 'ready_for_delivery' AND x.order_status = 'ready_for_delivery')
      OR (p_status = 'delivered' AND x.order_status = 'delivered')
      OR (p_status = 'completed' AND x.order_status = 'completed')
      OR (p_status = 'cancelled' AND x.order_status = 'cancelled')
      OR (p_status = 'refunded' AND x.payment_status IN ('partially_refunded','refunded'))
    );
  RETURN jsonb_build_object(
    'total', v_total,
    'page', v_page,
    'pageSize', v_size,
    'orders', coalesce((
      SELECT jsonb_agg(row_to_json(r) ORDER BY r."createdAt" DESC)
      FROM (
        SELECT x.order_number AS "orderNumber", x.created_at AS "createdAt",
               x.payment_status AS "paymentStatus", x.order_status AS "orderStatus",
               x.delivered_at AS "deliveredAt", x.completed_at AS "completedAt",
               x.total_paise AS "totalPaise",
               (SELECT coalesce(jsonb_agg(jsonb_build_object(
                  'productName', i.product_name,
                  'quantity', i.quantity,
                  'totalPricePaise', i.total_price_paise
                ) ORDER BY i.created_at), '[]'::jsonb)
                FROM public.store_order_items i WHERE i.order_id = x.id) AS items
        FROM public.store_customer_ownership o
        JOIN public.store_orders x ON x.id = o.order_id
        WHERE o.customer_id = v_uid
          AND (p_search IS NULL OR x.order_number ILIKE '%' || btrim(p_search) || '%')
          AND (
            p_status = 'all'
            OR (p_status = 'pending_payment' AND x.payment_status = 'pending')
            OR (p_status = 'paid' AND x.payment_status = 'paid')
            OR (p_status = 'in_progress' AND x.order_status = 'in_progress')
            OR (p_status = 'ready_for_delivery' AND x.order_status = 'ready_for_delivery')
            OR (p_status = 'delivered' AND x.order_status = 'delivered')
            OR (p_status = 'completed' AND x.order_status = 'completed')
            OR (p_status = 'cancelled' AND x.order_status = 'cancelled')
            OR (p_status = 'refunded' AND x.payment_status IN ('partially_refunded','refunded'))
          )
        ORDER BY x.created_at DESC
        OFFSET v_offset LIMIT v_size
      ) r
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_order_detail(p_order_number text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.store_orders%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  SELECT x.* INTO v_order
  FROM public.store_orders x
  JOIN public.store_customer_ownership o ON o.order_id = x.id
  WHERE x.order_number = p_order_number AND o.customer_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;
  RETURN public.get_store_order_status(v_order.order_number,
    v_order.customer_access_token_hash);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_receipt(p_order_number text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.store_orders%ROWTYPE;
  v_payment public.store_payments%ROWTYPE;
  v_transaction public.store_payment_transactions%ROWTYPE;
  v_refund bigint;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  SELECT x.* INTO v_order
  FROM public.store_orders x
  JOIN public.store_customer_ownership o ON o.order_id = x.id
  WHERE x.order_number = p_order_number AND o.customer_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Receipt not found.'; END IF;
  IF v_order.payment_status NOT IN ('paid','partially_refunded','refunded') THEN
    RAISE EXCEPTION 'Receipt is not eligible.';
  END IF;
  SELECT * INTO v_payment FROM public.store_payments WHERE order_id = v_order.id;
  SELECT * INTO v_transaction
  FROM public.store_payment_transactions
  WHERE payment_id = v_payment.id
    AND payment_status IN ('captured','partially_refunded','refunded')
  ORDER BY verified_at ASC NULLS LAST, created_at ASC LIMIT 1;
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
      FROM public.store_order_items WHERE order_id = v_order.id
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_customer_account_deletion()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  UPDATE public.customer_profiles
  SET account_status = 'deletion_requested',
      deletion_requested_at = coalesce(deletion_requested_at, now())
  WHERE id = v_uid;
  RETURN jsonb_build_object('status', 'deletion_requested');
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_store_notification(
  p_order_id uuid,
  p_event_type text,
  p_channel text DEFAULT 'email'
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_customer_id uuid;
  v_id uuid;
  v_key text;
BEGIN
  IF p_order_id IS NULL OR p_event_type IS NULL
     OR p_channel NOT IN ('email','whatsapp') THEN
    RAISE EXCEPTION 'Invalid notification event.';
  END IF;
  SELECT customer_id INTO v_customer_id
  FROM public.store_customer_ownership WHERE order_id = p_order_id;
  IF v_customer_id IS NULL THEN
    RETURN NULL;
  END IF;
  v_key := p_order_id::text || ':' || p_event_type;
  INSERT INTO public.store_notification_outbox(
    customer_id, order_id, channel, event_type, idempotency_key, payload
  )
  VALUES (
    v_customer_id, p_order_id, p_channel, p_event_type, v_key,
    jsonb_build_object('orderId', p_order_id, 'eventType', p_event_type)
  )
  ON CONFLICT (channel, idempotency_key) DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_customer_notification(
  p_customer_id uuid,
  p_event_type text,
  p_channel text DEFAULT 'email',
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_key text;
BEGIN
  IF p_customer_id IS NULL
     OR p_event_type IS NULL
     OR p_channel NOT IN ('email','whatsapp')
  THEN RAISE EXCEPTION 'Invalid customer notification event.'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.customer_profiles WHERE id = p_customer_id
  ) THEN RAISE EXCEPTION 'Customer profile not found.'; END IF;

  v_key := p_customer_id::text || ':account:' || p_event_type;
  INSERT INTO public.store_notification_outbox(
    customer_id, order_id, channel, event_type, idempotency_key, payload
  )
  VALUES (
    p_customer_id, NULL, p_channel, p_event_type, v_key,
    coalesce(p_payload, '{}'::jsonb)
  )
  ON CONFLICT (channel, idempotency_key) DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_store_notification(uuid, text, text)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enqueue_customer_notification(uuid, text, text, jsonb)
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.store_customer_ownership_notification_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_preferences jsonb;
BEGIN
  SELECT notification_preferences INTO v_preferences
  FROM public.customer_profiles
  WHERE id = NEW.customer_id;
  IF coalesce((v_preferences->>'emailTransactional')::boolean, true) THEN
    PERFORM public.enqueue_store_notification(NEW.order_id, 'order_confirmation', 'email');
  END IF;
  IF coalesce((v_preferences->>'whatsappTransactional')::boolean, false) THEN
    PERFORM public.enqueue_store_notification(NEW.order_id, 'order_confirmation', 'whatsapp');
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.store_customer_ownership_notification_trigger()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS store_customer_ownership_notification ON public.store_customer_ownership;
CREATE TRIGGER store_customer_ownership_notification
AFTER INSERT ON public.store_customer_ownership
FOR EACH ROW EXECUTE FUNCTION public.store_customer_ownership_notification_trigger();

CREATE OR REPLACE FUNCTION public.store_customer_notification_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_event text;
  v_events text[];
  v_customer_id uuid;
  v_preferences jsonb;
BEGIN
  v_events := ARRAY[]::text[];
  IF TG_TABLE_NAME = 'store_orders' THEN
    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
      v_event := CASE NEW.payment_status
        WHEN 'paid' THEN 'payment_successful'
        WHEN 'failed' THEN 'payment_failed'
        WHEN 'partially_refunded' THEN 'refund_processed'
        WHEN 'refunded' THEN 'refund_processed'
        ELSE NULL
      END;
      IF v_event IS NOT NULL THEN v_events := array_append(v_events, v_event); END IF;
    END IF;
    IF NEW.order_status IS DISTINCT FROM OLD.order_status THEN
      v_event := CASE NEW.order_status
        WHEN 'requirements_received' THEN 'requirements_received'
        WHEN 'accepted' THEN 'project_accepted'
        WHEN 'in_progress' THEN 'project_in_progress'
        WHEN 'ready_for_delivery' THEN 'ready_for_delivery'
        WHEN 'delivered' THEN 'order_delivered'
        WHEN 'completed' THEN 'order_completed'
        WHEN 'cancelled' THEN 'order_cancelled'
        ELSE NULL
      END;
      IF v_event IS NOT NULL THEN v_events := array_append(v_events, v_event); END IF;
    END IF;
  END IF;
  IF cardinality(v_events) > 0 THEN
    SELECT customer_id INTO v_customer_id
    FROM public.store_customer_ownership WHERE order_id = NEW.id;
    IF v_customer_id IS NOT NULL THEN
      SELECT notification_preferences INTO v_preferences
      FROM public.customer_profiles WHERE id = v_customer_id;
      FOREACH v_event IN ARRAY v_events LOOP
        IF coalesce((v_preferences->>'emailTransactional')::boolean, true) THEN
          PERFORM public.enqueue_store_notification(NEW.id, v_event, 'email');
        END IF;
        IF coalesce((v_preferences->>'whatsappTransactional')::boolean, false) THEN
          PERFORM public.enqueue_store_notification(NEW.id, v_event, 'whatsapp');
        END IF;
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_customer_notification_order_events ON public.store_orders;
CREATE TRIGGER store_customer_notification_order_events
AFTER UPDATE ON public.store_orders
FOR EACH ROW EXECUTE FUNCTION public.store_customer_notification_trigger();

REVOKE ALL ON FUNCTION public.store_customer_notification_trigger()
FROM PUBLIC, anon, authenticated;

ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_customer_ownership ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_customer_claim_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_notification_delivery_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_profiles_self ON public.customer_profiles;
CREATE POLICY customer_profiles_self ON public.customer_profiles
FOR ALL TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

REVOKE ALL ON TABLE
  public.customer_profiles,
  public.store_customer_ownership,
  public.store_customer_claim_audit,
  public.store_notification_preferences,
  public.store_notification_outbox,
  public.store_notification_delivery_history
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.customer_profiles TO service_role;
GRANT SELECT, UPDATE ON TABLE public.store_notification_outbox TO service_role;
GRANT INSERT ON TABLE public.store_notification_delivery_history TO service_role;

GRANT SELECT ON TABLE public.customer_profiles TO authenticated;

REVOKE ALL ON FUNCTION
  public.ensure_customer_profile(text, text),
  public.get_customer_profile(),
  public.update_customer_profile(text, text, jsonb, jsonb),
  public.link_store_order_to_verified_customer(text),
  public.claim_store_order(text, text),
  public.get_customer_dashboard(),
  public.get_customer_orders(integer, integer, text, text),
  public.get_customer_order_detail(text),
  public.get_customer_receipt(text),
  public.request_customer_account_deletion()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.ensure_customer_profile(text, text),
  public.get_customer_profile(),
  public.update_customer_profile(text, text, jsonb, jsonb),
  public.link_store_order_to_verified_customer(text),
  public.claim_store_order(text, text),
  public.get_customer_dashboard(),
  public.get_customer_orders(integer, integer, text, text),
  public.get_customer_order_detail(text),
  public.get_customer_receipt(text),
  public.request_customer_account_deletion()
TO authenticated;

COMMIT;
