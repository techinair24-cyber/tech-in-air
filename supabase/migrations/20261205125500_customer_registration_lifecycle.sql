BEGIN;

ALTER TABLE public.customer_profiles
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS privacy_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_request_reason text;

CREATE OR REPLACE FUNCTION public.customer_is_registered()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.customer_profiles
    WHERE id = auth.uid()
      AND account_status <> 'deleted'
      AND length(btrim(full_name)) BETWEEN 2 AND 120
      AND lower(btrim(full_name)) <> 'customer'
      AND mobile_phone ~ '^\+[1-9][0-9]{7,14}$'
      AND terms_accepted_at IS NOT NULL
      AND privacy_accepted_at IS NOT NULL
      AND public.customer_is_verified()
  );
$$;

REVOKE ALL ON FUNCTION public.customer_is_registered()
FROM PUBLIC, anon, authenticated;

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
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO v_user FROM auth.users WHERE id = v_uid;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'id', v_uid,
    'fullName', v_profile.full_name,
    'email', v_user.email,
    'mobilePhone', v_profile.mobile_phone,
    'billingAddress', v_profile.billing_address,
    'notificationPreferences', v_profile.notification_preferences,
    'accountStatus', v_profile.account_status,
    'deletionRequestedAt', v_profile.deletion_requested_at,
    'deletionRequestReason', v_profile.deletion_request_reason,
    'termsAcceptedAt', v_profile.terms_accepted_at,
    'privacyAcceptedAt', v_profile.privacy_accepted_at,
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
  v_phone text := nullif(btrim(coalesce(p_mobile_phone, '')), '');
  v_address jsonb := coalesce(p_billing_address, '{}'::jsonb);
  v_preferences jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Customer registration required.';
  END IF;
  IF length(v_name) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Invalid customer name.';
  END IF;
  IF v_phone IS NOT NULL AND v_phone !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'Enter a mobile number with country code.';
  END IF;
  IF v_address <> '{}'::jsonb AND jsonb_typeof(v_address) <> 'object' THEN
    RAISE EXCEPTION 'Invalid billing address.';
  END IF;
  v_preferences := coalesce(p_notification_preferences, '{}'::jsonb);
  IF jsonb_typeof(v_preferences) <> 'object' THEN
    RAISE EXCEPTION 'Invalid notification preferences.';
  END IF;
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
      mobile_phone = v_phone,
      billing_address = v_address,
      notification_preferences = v_preferences
  WHERE id = v_uid
    AND account_status <> 'deleted';
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer profile not found.'; END IF;
  RETURN public.get_customer_profile();
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_customer_registration(
  p_full_name text,
  p_mobile_phone text,
  p_terms_accepted boolean,
  p_privacy_accepted boolean
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_full_name, ''));
  v_phone text := btrim(coalesce(p_mobile_phone, ''));
  v_inserted uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() THEN
    RAISE EXCEPTION 'Email verification required.';
  END IF;
  IF length(v_name) NOT BETWEEN 2 AND 120 OR lower(v_name) = 'customer' THEN
    RAISE EXCEPTION 'Enter a valid customer name.';
  END IF;
  IF v_phone !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'Enter a mobile number with country code.';
  END IF;
  IF p_terms_accepted IS DISTINCT FROM true
     OR p_privacy_accepted IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Terms and Privacy Policy acceptance are required.';
  END IF;

  INSERT INTO public.customer_profiles(
    id, full_name, mobile_phone, terms_accepted_at, privacy_accepted_at
  )
  VALUES (v_uid, v_name, v_phone, now(), now())
  ON CONFLICT (id) DO NOTHING
  RETURNING id INTO v_inserted;
  IF v_inserted IS NULL THEN
    RAISE EXCEPTION 'Customer account is already registered.';
  END IF;

  PERFORM public.enqueue_customer_notification(
    v_uid, 'welcome', 'email', jsonb_build_object('eventType', 'welcome')
  );
  RETURN public.get_customer_profile();
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_customer_profile_setup(
  p_full_name text,
  p_mobile_phone text,
  p_terms_accepted boolean,
  p_privacy_accepted boolean
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_full_name, ''));
  v_phone text := btrim(coalesce(p_mobile_phone, ''));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() THEN
    RAISE EXCEPTION 'Email verification required.';
  END IF;
  IF length(v_name) NOT BETWEEN 2 AND 120 OR lower(v_name) = 'customer' THEN
    RAISE EXCEPTION 'Enter a valid customer name.';
  END IF;
  IF v_phone !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'Enter a mobile number with country code.';
  END IF;
  IF p_terms_accepted IS DISTINCT FROM true
     OR p_privacy_accepted IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Terms and Privacy Policy acceptance are required.';
  END IF;

  UPDATE public.customer_profiles
  SET full_name = v_name,
      mobile_phone = v_phone,
      terms_accepted_at = coalesce(terms_accepted_at, now()),
      privacy_accepted_at = coalesce(privacy_accepted_at, now())
  WHERE id = v_uid
    AND account_status <> 'deleted';
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer profile not found.'; END IF;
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
  v_existing uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() THEN RAISE EXCEPTION 'Email verification required.'; END IF;
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Complete customer registration before linking an order.';
  END IF;
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$' THEN
    RAISE EXCEPTION 'Invalid order reference.';
  END IF;
  SELECT * INTO v_order FROM public.store_orders WHERE order_number = p_order_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;

  INSERT INTO public.store_customer_ownership(order_id, customer_id, claim_method)
  VALUES (v_order.id, v_uid, 'checkout_authenticated')
  ON CONFLICT (order_id) DO NOTHING;
  SELECT customer_id INTO v_existing
  FROM public.store_customer_ownership WHERE order_id = v_order.id;
  IF v_existing <> v_uid THEN
    RAISE EXCEPTION 'Order belongs to another customer.';
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.link_store_order_to_verified_customer_service(
  p_order_number text,
  p_customer_id uuid
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_existing uuid;
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_customer_id IS NULL THEN
    RAISE EXCEPTION 'Invalid customer order link.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = p_customer_id AND email_confirmed_at IS NOT NULL
  ) THEN RAISE EXCEPTION 'Customer email is not verified.'; END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.customer_profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.id = p_customer_id
      AND p.account_status <> 'deleted'
      AND length(btrim(p.full_name)) BETWEEN 2 AND 120
      AND lower(btrim(p.full_name)) <> 'customer'
      AND p.mobile_phone ~ '^\+[1-9][0-9]{7,14}$'
      AND p.terms_accepted_at IS NOT NULL
      AND p.privacy_accepted_at IS NOT NULL
      AND u.email_confirmed_at IS NOT NULL
  ) THEN
    RETURN false;
  END IF;

  SELECT * INTO v_order FROM public.store_orders WHERE order_number = p_order_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;
  INSERT INTO public.store_customer_ownership(order_id, customer_id, claim_method)
  VALUES (v_order.id, p_customer_id, 'checkout_authenticated')
  ON CONFLICT (order_id) DO NOTHING;
  SELECT customer_id INTO v_existing
  FROM public.store_customer_ownership WHERE order_id = v_order.id;
  IF v_existing <> p_customer_id THEN
    RAISE EXCEPTION 'Order belongs to another customer.';
  END IF;
  RETURN true;
END;
$$;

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
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() THEN RAISE EXCEPTION 'Email verification required.'; END IF;
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Complete customer registration before claiming an order.';
  END IF;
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
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Customer registration required.';
  END IF;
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
               x.total_paise AS "totalPaise",
               (SELECT coalesce(jsonb_agg(jsonb_build_object(
                  'productName', i.product_name,
                  'quantity', i.quantity
                ) ORDER BY i.created_at), '[]'::jsonb)
                FROM public.store_order_items i WHERE i.order_id = x.id) AS items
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
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Customer registration required.';
  END IF;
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
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Customer registration required.';
  END IF;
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
  IF NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Customer registration required.';
  END IF;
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

CREATE OR REPLACE FUNCTION public.request_customer_account_deletion(
  p_reason text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_session_id uuid;
  v_session_created_at timestamptz;
  v_profile public.customer_profiles%ROWTYPE;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT public.customer_is_verified() OR NOT public.customer_is_registered() THEN
    RAISE EXCEPTION 'Verified customer account required.';
  END IF;
  IF length(coalesce(v_reason, '')) > 1000 THEN
    RAISE EXCEPTION 'Deletion reason must be 1000 characters or fewer.';
  END IF;
  IF coalesce(auth.jwt()->>'session_id', '') !~
    '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  THEN
    RAISE EXCEPTION 'Recent authentication required.';
  END IF;
  v_session_id := (auth.jwt()->>'session_id')::uuid;
  SELECT created_at INTO v_session_created_at
  FROM auth.sessions
  WHERE id = v_session_id AND user_id = v_uid;
  IF NOT FOUND OR v_session_created_at < statement_timestamp() - interval '15 minutes'
     OR v_session_created_at > statement_timestamp() + interval '1 minute'
  THEN RAISE EXCEPTION 'Recent authentication required.'; END IF;

  SELECT * INTO v_profile
  FROM public.customer_profiles
  WHERE id = v_uid
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer profile not found.'; END IF;
  IF v_profile.account_status = 'deleted' THEN
    RAISE EXCEPTION 'This account has already been closed.';
  END IF;
  IF v_profile.account_status = 'deletion_requested' THEN
    RETURN jsonb_build_object(
      'status', v_profile.account_status,
      'requestedAt', v_profile.deletion_requested_at
    );
  END IF;

  UPDATE public.customer_profiles
  SET account_status = 'deletion_requested',
      deletion_requested_at = now(),
      deletion_request_reason = v_reason
  WHERE id = v_uid;
  IF coalesce(
    (v_profile.notification_preferences->>'emailTransactional')::boolean,
    true
  ) THEN
    PERFORM public.enqueue_customer_notification(
      v_uid, 'account_deletion_requested', 'email',
      jsonb_build_object('eventType', 'account_deletion_requested')
    );
  END IF;
  RETURN jsonb_build_object(
    'status', 'deletion_requested',
    'requestedAt', now()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_customer_account_deletion()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  RETURN public.request_customer_account_deletion(NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_customer_profile(text, text)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_customer_registration(text, text, boolean, boolean)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_customer_profile_setup(text, text, boolean, boolean)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.link_store_order_to_verified_customer(text)
FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.link_store_order_to_verified_customer_service(text, uuid)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_store_order(text, text)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_customer_dashboard()
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_customer_orders(integer, integer, text, text)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_customer_order_detail(text)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_customer_receipt(text)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.request_customer_account_deletion(text)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.request_customer_account_deletion()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.complete_customer_registration(text, text, boolean, boolean)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_customer_profile_setup(text, text, boolean, boolean)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.link_store_order_to_verified_customer_service(text, uuid)
TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_store_order(text, text)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_dashboard()
TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_orders(integer, integer, text, text)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_order_detail(text)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_receipt(text)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_customer_account_deletion(text)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_customer_account_deletion()
TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_profile()
TO authenticated;

COMMIT;
