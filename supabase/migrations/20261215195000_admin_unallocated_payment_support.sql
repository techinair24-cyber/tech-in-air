BEGIN;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS idempotency_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS payments_idempotency_key_unique_idx
  ON public.payments (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

DO $$
DECLARE
  v_constraint_name text;
BEGIN
  FOR v_constraint_name IN
    SELECT constraint_row.conname
    FROM pg_constraint AS constraint_row
    WHERE constraint_row.conrelid = 'public.payments'::regclass
      AND constraint_row.contype = 'c'
      AND position('invoice_id IS NOT NULL' IN pg_get_constraintdef(constraint_row.oid)) > 0
      AND position('project_id IS NOT NULL' IN pg_get_constraintdef(constraint_row.oid)) > 0
  LOOP
    EXECUTE format('ALTER TABLE public.payments DROP CONSTRAINT %I', v_constraint_name);
  END LOOP;
END;
$$;

DROP FUNCTION IF EXISTS public.record_admin_payment(uuid, uuid, uuid, bigint, text, text, timestamptz, text);

CREATE OR REPLACE FUNCTION public.record_admin_payment(
  p_invoice_id uuid,
  p_project_id uuid,
  p_customer_id uuid,
  p_amount_minor bigint,
  p_payment_method text,
  p_request_id uuid,
  p_transaction_reference text DEFAULT NULL,
  p_paid_at timestamptz DEFAULT now(),
  p_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing public.payments%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_project_id uuid := p_project_id;
  v_expected_project_id uuid;
  v_payment_id uuid;
  v_currency text := 'INR';
BEGIN
  IF p_customer_id IS NULL
    OR p_amount_minor IS NULL
    OR p_amount_minor <= 0
    OR p_payment_method IS NULL
    OR p_payment_method NOT IN ('upi', 'bank_transfer', 'cash', 'other')
    OR p_request_id IS NULL
    OR p_paid_at IS NULL
    OR length(coalesce(p_transaction_reference, '')) > 200
  THEN
    RAISE EXCEPTION 'A valid customer, payment amount, method, and date are required.';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));
  v_expected_project_id := p_project_id;
  IF p_invoice_id IS NOT NULL THEN
    SELECT invoice.project_id
    INTO v_expected_project_id
    FROM public.invoices AS invoice
    WHERE invoice.id = p_invoice_id;
  END IF;

  SELECT * INTO v_existing
  FROM public.payments
  WHERE idempotency_key = p_request_id
  FOR UPDATE;
  IF FOUND THEN
    IF v_existing.customer_id IS DISTINCT FROM p_customer_id
      OR v_existing.invoice_id IS DISTINCT FROM p_invoice_id
      OR v_existing.project_id IS DISTINCT FROM v_expected_project_id
      OR v_existing.amount_minor IS DISTINCT FROM p_amount_minor
      OR v_existing.payment_method IS DISTINCT FROM p_payment_method
      OR v_existing.transaction_reference IS DISTINCT FROM nullif(btrim(p_transaction_reference), '')
      OR v_existing.paid_at IS DISTINCT FROM p_paid_at
      OR v_existing.notes IS DISTINCT FROM coalesce(p_notes, '')
    THEN
      RAISE EXCEPTION 'This payment request ID was already used with different details.';
    END IF;
    RETURN v_existing.id;
  END IF;

  IF p_invoice_id IS NOT NULL THEN
    SELECT * INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;
    IF NOT FOUND OR v_invoice.status NOT IN ('issued', 'partially_paid', 'overdue') THEN
      RAISE EXCEPTION 'The invoice is not available for payment.';
    END IF;
    IF p_customer_id IS DISTINCT FROM v_invoice.customer_id
      OR p_amount_minor > v_invoice.total_minor - v_invoice.amount_paid_minor
    THEN
      RAISE EXCEPTION 'The payment does not match the invoice or exceeds its outstanding balance.';
    END IF;
    IF p_project_id IS NOT NULL AND p_project_id IS DISTINCT FROM v_invoice.project_id THEN
      RAISE EXCEPTION 'The selected project does not match the invoice.';
    END IF;
    v_project_id := coalesce(v_project_id, v_invoice.project_id);
    v_currency := v_invoice.currency;
  END IF;

  IF v_project_id IS NOT NULL THEN
    PERFORM 1
    FROM public.customer_projects
    WHERE id = v_project_id
      AND customer_id = p_customer_id
      AND amount_paid_minor + p_amount_minor <= agreed_price_minor
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The project is unavailable or the payment exceeds the agreed balance.';
    END IF;
  END IF;

  INSERT INTO public.payments (
    invoice_id, project_id, customer_id, amount_minor, currency, payment_method,
    idempotency_key, transaction_reference, paid_at, notes
  )
  VALUES (
    p_invoice_id, v_project_id, p_customer_id, p_amount_minor, v_currency,
    p_payment_method, p_request_id, nullif(btrim(p_transaction_reference), ''), p_paid_at, coalesce(p_notes, '')
  )
  RETURNING id INTO v_payment_id;

  IF p_invoice_id IS NOT NULL THEN
    UPDATE public.invoices
    SET amount_paid_minor = amount_paid_minor + p_amount_minor,
        status = CASE
          WHEN amount_paid_minor + p_amount_minor = total_minor THEN 'paid'
          WHEN due_date IS NOT NULL AND due_date < current_date THEN 'overdue'
          ELSE 'partially_paid'
        END,
        updated_at = now()
    WHERE id = p_invoice_id;
  END IF;

  IF v_project_id IS NOT NULL THEN
    UPDATE public.customer_projects
    SET amount_paid_minor = amount_paid_minor + p_amount_minor,
        updated_at = now()
    WHERE id = v_project_id AND customer_id = p_customer_id;
  END IF;

  RETURN v_payment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.link_admin_unallocated_payment(
  p_payment_id uuid,
  p_invoice_id uuid DEFAULT NULL,
  p_project_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_project public.customer_projects%ROWTYPE;
  v_project_id uuid := p_project_id;
  v_linked_payment_id uuid;
BEGIN
  IF p_payment_id IS NULL
    OR (p_invoice_id IS NULL AND p_project_id IS NULL)
    OR (p_invoice_id IS NOT NULL AND p_project_id IS NOT NULL)
  THEN
    RAISE EXCEPTION 'Select exactly one invoice or project for the unallocated payment.';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The payment was not found.';
  END IF;
  IF v_payment.invoice_id IS NOT NULL OR v_payment.project_id IS NOT NULL THEN
    RAISE EXCEPTION 'Only an unallocated payment can be linked.';
  END IF;

  IF p_invoice_id IS NOT NULL THEN
    SELECT * INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;
    IF NOT FOUND
      OR v_invoice.customer_id IS DISTINCT FROM v_payment.customer_id
      OR v_invoice.status NOT IN ('issued', 'partially_paid', 'overdue')
      OR v_invoice.currency IS DISTINCT FROM v_payment.currency
      OR v_payment.amount_minor > v_invoice.total_minor - v_invoice.amount_paid_minor
    THEN
      RAISE EXCEPTION 'The invoice does not match this payment or has insufficient outstanding balance.';
    END IF;
    v_project_id := v_invoice.project_id;
  END IF;

  IF v_project_id IS NOT NULL THEN
    SELECT * INTO v_project
    FROM public.customer_projects
    WHERE id = v_project_id
      AND customer_id = v_payment.customer_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The project does not belong to this payment customer.';
    END IF;
    IF v_payment.amount_minor > v_project.agreed_price_minor - v_project.amount_paid_minor THEN
      RAISE EXCEPTION 'The payment exceeds the project outstanding balance.';
    END IF;
  END IF;

  UPDATE public.payments
  SET invoice_id = p_invoice_id,
      project_id = v_project_id
  WHERE id = p_payment_id
    AND invoice_id IS NULL
    AND project_id IS NULL
  RETURNING id INTO v_linked_payment_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The payment was linked by another administrator. Refresh and try again.';
  END IF;

  IF p_invoice_id IS NOT NULL THEN
    UPDATE public.invoices
    SET amount_paid_minor = amount_paid_minor + v_payment.amount_minor,
        status = CASE
          WHEN amount_paid_minor + v_payment.amount_minor = total_minor THEN 'paid'
          WHEN due_date IS NOT NULL AND due_date < current_date THEN 'overdue'
          ELSE 'partially_paid'
        END,
        updated_at = now()
    WHERE id = p_invoice_id;
  END IF;

  IF v_project_id IS NOT NULL THEN
    UPDATE public.customer_projects
    SET amount_paid_minor = amount_paid_minor + v_payment.amount_minor,
        updated_at = now()
    WHERE id = v_project_id
      AND customer_id = v_payment.customer_id;
  END IF;

  RETURN v_linked_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_admin_payment(uuid, uuid, uuid, bigint, text, uuid, text, timestamptz, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_admin_payment(uuid, uuid, uuid, bigint, text, uuid, text, timestamptz, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.link_admin_unallocated_payment(uuid, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_admin_unallocated_payment(uuid, uuid, uuid)
  TO service_role;

COMMIT;
