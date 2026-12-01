BEGIN;

-- 1. Customer orders

CREATE TABLE public.store_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_number TEXT NOT NULL UNIQUE DEFAULT (
        'TIA-' || upper(replace(gen_random_uuid()::text, '-', ''))
    ),

    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_whatsapp TEXT,

    delivery_method TEXT NOT NULL DEFAULT 'whatsapp'
        CHECK (delivery_method IN (
            'whatsapp', 'email', 'both'
        )),

    customer_requirements TEXT,

    currency TEXT NOT NULL DEFAULT 'INR'
        CHECK (currency = 'INR'),

    subtotal_paise BIGINT NOT NULL
        CHECK (subtotal_paise >= 0),

    discount_paise BIGINT NOT NULL DEFAULT 0
        CHECK (discount_paise >= 0),

    tax_paise BIGINT NOT NULL DEFAULT 0
        CHECK (tax_paise >= 0),

    total_paise BIGINT NOT NULL
        CHECK (total_paise > 0),

    CHECK (discount_paise <= subtotal_paise),

    CHECK (
        total_paise =
        subtotal_paise - discount_paise + tax_paise
    ),

    payment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (payment_status IN (
            'pending',
            'authorized',
            'paid',
            'failed',
            'partially_refunded',
            'refunded'
        )),

    order_status TEXT NOT NULL DEFAULT 'pending_payment'
        CHECK (order_status IN (
            'pending_payment',
            'confirmed',
            'requirements_received',
            'accepted',
            'in_progress',
            'ready_for_delivery',
            'delivered',
            'completed',
            'cancelled'
        )),

    pricing_version TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);


-- 2. Products and configurations

CREATE TABLE public.store_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL
        REFERENCES public.store_orders(id)
        ON DELETE RESTRICT,

    product_id TEXT NOT NULL,
    product_slug TEXT NOT NULL,
    product_name TEXT NOT NULL,
    category_id TEXT NOT NULL,

    configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
    selected_addons JSONB NOT NULL DEFAULT '[]'::jsonb,
    pricing_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,

    delivery_speed TEXT NOT NULL DEFAULT 'standard'
        CHECK (delivery_speed IN (
            'standard', 'priority'
        )),

    quantity INTEGER NOT NULL DEFAULT 1
        CHECK (quantity > 0),

    unit_price_paise BIGINT NOT NULL
        CHECK (unit_price_paise >= 0),

    total_price_paise BIGINT NOT NULL
        CHECK (total_price_paise >= 0),

    CHECK (
        total_price_paise =
        unit_price_paise * quantity
    ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 3. Razorpay payment records

CREATE TABLE public.store_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL
        REFERENCES public.store_orders(id)
        ON DELETE RESTRICT,

    provider TEXT NOT NULL DEFAULT 'razorpay'
        CHECK (provider = 'razorpay'),

    razorpay_order_id TEXT NOT NULL,
    razorpay_payment_id TEXT UNIQUE,

    amount_paise BIGINT NOT NULL
        CHECK (amount_paise > 0),

    currency TEXT NOT NULL DEFAULT 'INR'
        CHECK (currency = 'INR'),

    payment_status TEXT NOT NULL DEFAULT 'created'
        CHECK (payment_status IN (
            'created',
            'authorized',
            'captured',
            'failed',
            'partially_refunded',
            'refunded'
        )),

    refunded_amount_paise BIGINT NOT NULL DEFAULT 0
        CHECK (
            refunded_amount_paise >= 0
            AND refunded_amount_paise <= amount_paise
        ),

    payment_method TEXT,
    signature_verified BOOLEAN NOT NULL DEFAULT false,
    verified_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 4. Order progress history

CREATE TABLE public.store_order_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL
        REFERENCES public.store_orders(id)
        ON DELETE RESTRICT,

    event_type TEXT NOT NULL,
    previous_status TEXT,
    new_status TEXT,
    event_message TEXT,

    actor_type TEXT NOT NULL DEFAULT 'system'
        CHECK (actor_type IN (
            'system', 'admin', 'customer', 'webhook'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 5. Webhook duplicate prevention

CREATE TABLE public.store_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    provider TEXT NOT NULL DEFAULT 'razorpay',
    provider_event_id TEXT NOT NULL,
    event_type TEXT NOT NULL,

    processing_status TEXT NOT NULL DEFAULT 'received'
        CHECK (processing_status IN (
            'received',
            'processing',
            'processed',
            'failed'
        )),

    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ,

    UNIQUE (provider, provider_event_id)
);


-- 6. Performance indexes

CREATE INDEX store_orders_created_at_idx
ON public.store_orders(created_at DESC);

CREATE INDEX store_orders_payment_status_idx
ON public.store_orders(payment_status);

CREATE INDEX store_orders_order_status_idx
ON public.store_orders(order_status);

CREATE INDEX store_order_items_order_id_idx
ON public.store_order_items(order_id);

CREATE INDEX store_payments_order_id_idx
ON public.store_payments(order_id);

CREATE INDEX store_payments_razorpay_order_idx
ON public.store_payments(razorpay_order_id);

CREATE INDEX store_order_events_order_id_idx
ON public.store_order_events(order_id);


-- 7. Automatic updated_at timestamps

CREATE FUNCTION public.store_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER store_orders_updated_at
BEFORE UPDATE ON public.store_orders
FOR EACH ROW
EXECUTE FUNCTION public.store_set_updated_at();

CREATE TRIGGER store_payments_updated_at
BEFORE UPDATE ON public.store_payments
FOR EACH ROW
EXECUTE FUNCTION public.store_set_updated_at();


-- 8. Enable database security

ALTER TABLE public.store_orders
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_order_items
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_payments
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_order_events
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_webhook_events
ENABLE ROW LEVEL SECURITY;


-- 9. Prevent direct public access

REVOKE ALL ON TABLE
    public.store_orders,
    public.store_order_items,
    public.store_payments,
    public.store_order_events,
    public.store_webhook_events
FROM PUBLIC, anon, authenticated;


-- 10. Secure backend access

GRANT SELECT, INSERT, UPDATE ON TABLE
    public.store_orders,
    public.store_order_items,
    public.store_payments,
    public.store_order_events,
    public.store_webhook_events
TO service_role;

COMMIT;
