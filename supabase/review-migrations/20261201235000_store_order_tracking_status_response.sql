-- OWNER REVIEW ONLY. This is a separate incremental replacement for the
-- secure order-status RPC; do not execute against production.
-- Returns only customer-safe status events and timestamps already stored in
-- the original Store schema. No tables, columns, or indexes are changed.

BEGIN;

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

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'status', order_event.new_status,
    'createdAt', order_event.created_at
  ) ORDER BY order_event.created_at, order_event.id), '[]'::jsonb)
  INTO v_status_events
  FROM public.store_order_events AS order_event
  WHERE order_event.order_id = v_order.id
    AND order_event.new_status IN (
      'confirmed',
      'requirements_received',
      'accepted',
      'in_progress',
      'ready_for_delivery',
      'delivered',
      'completed',
      'cancelled'
    )
    AND order_event.event_type NOT IN (
      'payment.duplicate_capture',
      'refund.processed',
      'refund.failed'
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

COMMIT;
