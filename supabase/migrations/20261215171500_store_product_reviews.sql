BEGIN;

DO $$
BEGIN
  IF to_regclass('public.reviews') IS NULL
     OR to_regclass('public.review_edit_tokens') IS NULL
     OR to_regclass('public.store_orders') IS NULL
     OR to_regclass('public.store_order_items') IS NULL
     OR to_regclass('public.store_customer_ownership') IS NULL
  THEN
    RAISE EXCEPTION 'Store product reviews require the existing review and secure customer order architecture.';
  END IF;
END;
$$;

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS review_type text,
  ADD COLUMN IF NOT EXISTS store_order_id uuid,
  ADD COLUMN IF NOT EXISTS store_product_id text,
  ADD COLUMN IF NOT EXISTS store_product_name text,
  ADD COLUMN IF NOT EXISTS verified_purchase boolean NOT NULL DEFAULT false;

UPDATE public.reviews
SET review_type = CASE
  WHEN project_type IS NOT NULL THEN 'project'
  WHEN service_name IS NOT NULL THEN 'service'
  ELSE 'project'
END
WHERE review_type IS NULL;

ALTER TABLE public.reviews
  ALTER COLUMN review_type SET DEFAULT 'project',
  ALTER COLUMN review_type SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reviews_review_type_check'
      AND conrelid = 'public.reviews'::regclass
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_review_type_check
      CHECK (review_type IN ('project', 'service', 'store_product'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reviews_store_order_id_fkey'
      AND conrelid = 'public.reviews'::regclass
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_store_order_id_fkey
      FOREIGN KEY (store_order_id)
      REFERENCES public.store_orders(id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reviews_store_product_snapshot_check'
      AND conrelid = 'public.reviews'::regclass
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_store_product_snapshot_check CHECK (
        (
          review_type = 'store_product'
          AND store_order_id IS NOT NULL
          AND length(btrim(coalesce(store_product_id, ''))) BETWEEN 1 AND 200
          AND length(btrim(coalesce(store_product_name, ''))) BETWEEN 1 AND 200
          AND verified_purchase = true
        )
        OR (
          review_type <> 'store_product'
          AND store_order_id IS NULL
          AND store_product_id IS NULL
          AND store_product_name IS NULL
          AND verified_purchase = false
        )
      );
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS reviews_store_order_product_unique
  ON public.reviews(store_order_id, store_product_id)
  WHERE store_order_id IS NOT NULL AND store_product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS reviews_store_product_approved_idx
  ON public.reviews(store_product_id, created_at DESC)
  WHERE review_type = 'store_product' AND status = 'approved';

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_product_reviews_public_read ON public.reviews;
CREATE POLICY store_product_reviews_public_read
ON public.reviews
FOR SELECT
TO anon, authenticated
USING (status = 'approved');

DROP POLICY IF EXISTS store_product_reviews_approved_guard ON public.reviews;
CREATE POLICY store_product_reviews_approved_guard
ON public.reviews
AS RESTRICTIVE
FOR SELECT
TO anon, authenticated
USING (
  status = 'approved'
  OR (auth.jwt()->'app_metadata'->>'role') = 'admin'
);

REVOKE ALL PRIVILEGES ON TABLE public.reviews
  FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.reviews
  FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  customer_name,
  customer_type,
  college_name,
  education,
  project_type,
  company_name,
  service_name,
  rating,
  review_text,
  photo_paths,
  status,
  created_at,
  review_type,
  store_product_id,
  store_product_name,
  verified_purchase
) ON TABLE public.reviews TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_store_product_review_purchases(
  p_customer_user_id uuid DEFAULT NULL,
  p_order_number text DEFAULT NULL,
  p_access_token_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
BEGIN
  IF p_customer_user_id IS NOT NULL
     AND (p_order_number IS NOT NULL OR p_access_token_hash IS NOT NULL)
  THEN
    RAISE EXCEPTION 'Invalid Store product review identity.';
  END IF;

  IF p_customer_user_id IS NULL
     AND (
       p_order_number IS NULL
       OR p_access_token_hash IS NULL
       OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     )
  THEN
    RAISE EXCEPTION 'Invalid Store product review identity.';
  END IF;

  IF p_customer_user_id IS NOT NULL THEN
    RETURN coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'orderNumber', x.order_number,
          'productId', item.product_id,
          'productName', item.product_name,
          'reviewed', EXISTS (
            SELECT 1
            FROM public.reviews AS review
            WHERE review.review_type = 'store_product'
              AND review.store_order_id = x.id
              AND review.store_product_id = item.product_id
          )
        )
        ORDER BY x.created_at DESC, item.created_at, item.id
      )
      FROM public.store_customer_ownership AS ownership
      JOIN public.store_orders AS x ON x.id = ownership.order_id
      JOIN public.store_order_items AS item ON item.order_id = x.id
      WHERE ownership.customer_id = p_customer_user_id
        AND x.order_status IN ('delivered', 'completed')
        AND x.payment_status IN ('paid', 'free')
    ), '[]'::jsonb);
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash;
  IF NOT FOUND THEN
    RETURN '[]'::jsonb;
  END IF;

  IF v_order.order_status NOT IN ('delivered', 'completed')
     OR v_order.payment_status NOT IN ('paid', 'free')
  THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN coalesce((
    SELECT jsonb_agg(
      jsonb_build_object(
        'orderNumber', v_order.order_number,
        'productId', item.product_id,
        'productName', item.product_name,
        'reviewed', EXISTS (
          SELECT 1
          FROM public.reviews AS review
          WHERE review.review_type = 'store_product'
            AND review.store_order_id = v_order.id
            AND review.store_product_id = item.product_id
        )
      )
      ORDER BY item.created_at, item.id
    )
    FROM public.store_order_items AS item
    WHERE item.order_id = v_order.id
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_store_product_review_purchases(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_store_product_review_purchases(uuid, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.create_store_product_customer_review(
  p_customer_user_id uuid,
  p_access_token_hash text,
  p_order_number text,
  p_product_id text,
  p_customer_name text,
  p_customer_type text,
  p_company_name text,
  p_rating integer,
  p_review_text text,
  p_edit_token_hash text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_item public.store_order_items%ROWTYPE;
  v_review_id text;
BEGIN
  IF p_customer_user_id IS NOT NULL
     AND p_access_token_hash IS NOT NULL
  THEN
    RAISE EXCEPTION 'Invalid Store product review identity.';
  END IF;
  IF p_customer_user_id IS NULL
     AND (
       p_access_token_hash IS NULL
       OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     )
  THEN
    RAISE EXCEPTION 'Invalid Store product review identity.';
  END IF;
  IF p_order_number IS NULL
     OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR length(btrim(coalesce(p_product_id, ''))) NOT BETWEEN 1 AND 200
     OR length(btrim(coalesce(p_customer_name, ''))) NOT BETWEEN 1 AND 120
     OR p_customer_type NOT IN ('Business', 'Individual')
     OR length(coalesce(p_company_name, '')) > 120
     OR p_rating IS NULL
     OR p_rating NOT BETWEEN 1 AND 5
     OR length(btrim(coalesce(p_review_text, ''))) NOT BETWEEN 10 AND 1000
     OR p_edit_token_hash IS NULL
     OR p_edit_token_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid Store product review.';
  END IF;

  IF p_customer_user_id IS NOT NULL THEN
    SELECT x.* INTO v_order
    FROM public.store_orders AS x
    JOIN public.store_customer_ownership AS ownership ON ownership.order_id = x.id
    WHERE x.order_number = p_order_number
      AND ownership.customer_id = p_customer_user_id;
  ELSE
    SELECT * INTO v_order
    FROM public.store_orders
    WHERE order_number = p_order_number
      AND customer_access_token_hash = p_access_token_hash;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store product review ownership could not be verified.';
  END IF;

  IF v_order.order_status NOT IN ('delivered', 'completed')
     OR v_order.payment_status NOT IN ('paid', 'free')
  THEN
    RAISE EXCEPTION 'Store product review is not eligible.';
  END IF;

  SELECT * INTO v_item
  FROM public.store_order_items
  WHERE order_id = v_order.id
    AND product_id = p_product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store product review item could not be verified.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.reviews
    WHERE review_type = 'store_product'
      AND store_order_id = v_order.id
      AND store_product_id = p_product_id
  ) THEN
    RAISE EXCEPTION 'This purchased product has already been reviewed for this order.';
  END IF;

  INSERT INTO public.reviews (
    customer_name,
    customer_type,
    company_name,
    service_name,
    rating,
    review_text,
    status,
    review_type,
    store_order_id,
    store_product_id,
    store_product_name,
    verified_purchase
  )
  VALUES (
    btrim(p_customer_name),
    p_customer_type,
    CASE WHEN p_customer_type = 'Business' THEN nullif(btrim(coalesce(p_company_name, '')), '') ELSE NULL END,
    'Store Product',
    p_rating,
    btrim(p_review_text),
    'pending',
    'store_product',
    v_order.id,
    p_product_id,
    v_item.product_name,
    true
  )
  RETURNING id::text INTO v_review_id;

  INSERT INTO public.review_edit_tokens (review_id, token_hash, expires_at)
  VALUES (v_review_id, p_edit_token_hash, now() + interval '90 days');

  RETURN v_review_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_store_product_customer_review(
  uuid, text, text, text, text, text, text, integer, text, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_store_product_customer_review(
  uuid, text, text, text, text, text, text, integer, text, text
) TO service_role;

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
    'totalPricePaise', total_price_paise,
    'reviewed', EXISTS (
      SELECT 1
      FROM public.reviews AS review
      WHERE review.review_type = 'store_product'
        AND review.store_order_id = v_order.id
        AND review.store_product_id = store_order_items.product_id
    )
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

REVOKE ALL ON FUNCTION public.consume_review_management_rate_limit(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_review_management_rate_limit(text, integer, integer)
  TO service_role;

COMMIT;
