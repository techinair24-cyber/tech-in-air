BEGIN;

DO $$
BEGIN
  IF to_regclass('public.store_orders') IS NULL
     OR to_regclass('public.store_order_items') IS NULL
     OR to_regclass('public.store_payment_attempts') IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'store_orders'
         AND column_name = 'customer_access_token_hash'
     )
     OR EXISTS (
       SELECT 1
       FROM (
         VALUES
           ('store_orders', 'id', 'uuid'),
           ('store_orders', 'order_number', 'text'),
           ('store_orders', 'customer_access_token_hash', 'text'),
           ('store_orders', 'payment_status', 'text'),
           ('store_orders', 'order_status', 'text'),
           ('store_orders', 'created_at', 'timestamptz'),
           ('store_order_items', 'order_id', 'uuid'),
           ('store_order_items', 'product_id', 'text'),
           ('store_payment_attempts', 'order_id', 'uuid'),
           ('store_payment_attempts', 'state', 'text')
       ) AS required(table_name, column_name, udt_name)
       LEFT JOIN information_schema.columns AS actual
         ON actual.table_schema = 'public'
        AND actual.table_name = required.table_name
        AND actual.column_name = required.column_name
       WHERE actual.udt_name IS DISTINCT FROM required.udt_name
     )
  THEN
    RAISE EXCEPTION 'Customer requirements require the secure Store checkout schema.';
  END IF;
END;
$$;

CREATE TABLE public.store_customer_service_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.store_orders(id) ON DELETE RESTRICT,
  product_id text NOT NULL CHECK (product_id IN (
    'career-fresher-resume',
    'career-linkedin-profile-services',
    'career-resume-review-update-services'
  )),
  requirements text NOT NULL CHECK (length(requirements) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id)
);

CREATE TABLE public.store_customer_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.store_orders(id) ON DELETE RESTRICT,
  product_id text NOT NULL CHECK (product_id IN (
    'career-fresher-resume',
    'career-linkedin-profile-services',
    'career-resume-review-update-services'
  )),
  client_upload_id uuid NOT NULL,
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 255),
  content_type text NOT NULL CHECK (content_type IN (
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  )),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 10485760),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  object_path text NOT NULL UNIQUE,
  upload_status text NOT NULL DEFAULT 'reserved'
    CHECK (upload_status IN ('reserved', 'uploaded', 'delete_pending', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  uploaded_at timestamptz,
  storage_deleted_at timestamptz
);

CREATE OR REPLACE FUNCTION public.prevent_store_payment_attempt_during_document_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM 1
  FROM public.store_orders
  WHERE id = NEW.order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store order not found.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.store_customer_documents AS document
    WHERE document.order_id = NEW.order_id
      AND document.upload_status = 'delete_pending'
  ) THEN
    RAISE EXCEPTION 'Store documents are being removed. Retry payment preparation.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_store_payment_attempt_during_document_deletion()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER store_payment_attempt_document_deletion_guard
BEFORE INSERT ON public.store_payment_attempts
FOR EACH ROW
EXECUTE FUNCTION public.prevent_store_payment_attempt_during_document_deletion();

CREATE INDEX store_customer_documents_order_idx
  ON public.store_customer_documents(order_id, created_at);

CREATE UNIQUE INDEX store_customer_documents_active_hash_idx
  ON public.store_customer_documents(order_id, product_id, content_sha256)
  WHERE upload_status IN ('reserved', 'uploaded');

ALTER TABLE public.store_customer_service_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_customer_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_customer_service_requirements,
  public.store_customer_documents
FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.store_customer_service_requirements,
  public.store_customer_documents
TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'store-customer-documents',
  'store-customer-documents',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png'
    ];

DROP POLICY IF EXISTS store_customer_documents_bucket_guard ON storage.objects;
CREATE POLICY store_customer_documents_bucket_guard
ON storage.objects AS RESTRICTIVE
FOR ALL
TO public
USING (
  bucket_id <> 'store-customer-documents'
  OR (SELECT auth.role()) = 'service_role'
)
WITH CHECK (
  bucket_id <> 'store-customer-documents'
  OR (SELECT auth.role()) = 'service_role'
);

CREATE OR REPLACE FUNCTION public.save_store_customer_service_requirements(
  p_order_number text,
  p_access_token_hash text,
  p_requirements text,
  p_product_ids text[]
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_product_id text;
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_access_token_hash IS NULL OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     OR p_requirements IS NULL OR length(p_requirements) > 5000
     OR p_product_ids IS NULL
     OR cardinality(p_product_ids) > 20
  THEN
    RAISE EXCEPTION 'Invalid Store customer requirements.';
  END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Store order not found.'; END IF;
  IF v_order.order_status IN ('cancelled', 'delivered', 'completed')
     OR v_order.payment_status IN ('refunded', 'partially_refunded')
  THEN RAISE EXCEPTION 'This Store order cannot accept requirements.'; END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(p_product_ids) AS requested(product_id)
    WHERE requested.product_id NOT IN (
      'career-fresher-resume',
      'career-linkedin-profile-services',
      'career-resume-review-update-services'
    )
  ) OR EXISTS (
    SELECT 1
    FROM unnest(p_product_ids) AS requested(product_id)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.store_order_items AS item
      WHERE item.order_id = v_order.id
        AND item.product_id = requested.product_id
    )
  ) THEN
    RAISE EXCEPTION 'Requirements do not match a Store service in this order.';
  END IF;

  IF nullif(btrim(p_requirements), '') IS NOT NULL THEN
    FOR v_product_id IN
      SELECT DISTINCT requested.product_id
      FROM unnest(p_product_ids) AS requested(product_id)
    LOOP
      INSERT INTO public.store_customer_service_requirements(
        order_id, product_id, requirements
      )
      VALUES (v_order.id, v_product_id, btrim(p_requirements))
      ON CONFLICT (order_id, product_id) DO UPDATE
      SET requirements = EXCLUDED.requirements;
    END LOOP;
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.reserve_store_customer_document_upload(
  p_order_number text,
  p_access_token_hash text,
  p_product_id text,
  p_client_upload_id uuid,
  p_file_name text,
  p_content_type text,
  p_file_size_bytes bigint,
  p_content_sha256 text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_document public.store_customer_documents%ROWTYPE;
  v_extension text;
  v_active_count integer;
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_access_token_hash IS NULL OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     OR p_product_id NOT IN (
       'career-fresher-resume',
       'career-linkedin-profile-services',
       'career-resume-review-update-services'
     )
     OR p_client_upload_id IS NULL
     OR p_file_name IS NULL
     OR length(btrim(p_file_name)) NOT BETWEEN 1 AND 255
     OR position('/' IN p_file_name) > 0
     OR position(chr(92) IN p_file_name) > 0
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
     OR p_file_size_bytes IS NULL OR p_file_size_bytes NOT BETWEEN 1 AND 10485760
  THEN RAISE EXCEPTION 'Invalid Store customer document.'; END IF;

  v_extension := CASE p_content_type
    WHEN 'application/pdf' THEN 'pdf'
    WHEN 'application/msword' THEN 'doc'
    WHEN 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' THEN 'docx'
    WHEN 'image/jpeg' THEN CASE
      WHEN lower(p_file_name) LIKE '%.jpeg' THEN 'jpeg'
      ELSE 'jpg'
    END
    WHEN 'image/png' THEN 'png'
    ELSE NULL
  END;
  IF v_extension IS NULL
     OR lower(p_file_name) NOT LIKE '%.' || v_extension
  THEN RAISE EXCEPTION 'The document type is not supported.'; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Store order not found.'; END IF;
  IF v_order.order_status IN ('cancelled', 'delivered', 'completed')
     OR v_order.payment_status IN ('refunded', 'partially_refunded')
  THEN RAISE EXCEPTION 'This Store order cannot accept documents.'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.store_order_items
    WHERE order_id = v_order.id AND product_id = p_product_id
  ) THEN RAISE EXCEPTION 'The selected service does not belong to this order.'; END IF;

  SELECT * INTO v_document
  FROM public.store_customer_documents
  WHERE order_id = v_order.id
    AND client_upload_id = p_client_upload_id
  FOR UPDATE;
  IF FOUND THEN
    IF v_document.product_id <> p_product_id
       OR v_document.file_name <> btrim(p_file_name)
       OR v_document.content_type <> p_content_type
       OR v_document.file_size_bytes <> p_file_size_bytes
       OR v_document.content_sha256 <> p_content_sha256
       OR v_document.upload_status IN ('delete_pending', 'removed')
    THEN RAISE EXCEPTION 'This document upload identifier was already used.'; END IF;
    RETURN jsonb_build_object(
      'documentId', v_document.id,
      'objectPath', v_document.object_path,
      'uploadStatus', v_document.upload_status,
      'duplicate', false
    );
  END IF;

  SELECT * INTO v_document
  FROM public.store_customer_documents
  WHERE order_id = v_order.id
    AND product_id = p_product_id
    AND content_sha256 = p_content_sha256
    AND upload_status IN ('reserved', 'uploaded')
  FOR UPDATE;
  IF FOUND THEN
    IF v_document.file_name <> btrim(p_file_name)
       OR v_document.content_type <> p_content_type
       OR v_document.file_size_bytes <> p_file_size_bytes
    THEN RAISE EXCEPTION 'A matching document is already attached to this service.'; END IF;
    RETURN jsonb_build_object(
      'documentId', v_document.id,
      'objectPath', v_document.object_path,
      'uploadStatus', v_document.upload_status,
      'duplicate', true
    );
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.store_customer_documents
  WHERE order_id = v_order.id
    AND upload_status IN ('reserved', 'uploaded');
  IF v_active_count >= 5 THEN
    RAISE EXCEPTION 'An order can include no more than five supporting documents.';
  END IF;

  INSERT INTO public.store_customer_documents(
    order_id, product_id, client_upload_id, file_name, content_type,
    file_size_bytes, content_sha256, object_path
  )
  VALUES (
    v_order.id, p_product_id, p_client_upload_id, btrim(p_file_name),
    p_content_type, p_file_size_bytes, p_content_sha256,
    v_order.id::text || '/' || gen_random_uuid()::text || '.' || v_extension
  )
  RETURNING * INTO v_document;

  RETURN jsonb_build_object(
    'documentId', v_document.id,
    'objectPath', v_document.object_path,
    'uploadStatus', v_document.upload_status,
    'duplicate', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_store_customer_document_upload(
  p_order_number text,
  p_access_token_hash text,
  p_document_id uuid,
  p_content_sha256 text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_access_token_hash IS NULL OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     OR p_document_id IS NULL
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
  THEN RAISE EXCEPTION 'Invalid Store customer document.'; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Store order not found.'; END IF;
  IF v_order.order_status IN ('cancelled', 'delivered', 'completed')
     OR v_order.payment_status IN ('refunded', 'partially_refunded')
  THEN RAISE EXCEPTION 'This Store order cannot accept document uploads.'; END IF;

  UPDATE public.store_customer_documents
  SET upload_status = 'uploaded',
      uploaded_at = coalesce(uploaded_at, now())
  WHERE id = p_document_id
    AND order_id = v_order.id
    AND content_sha256 = p_content_sha256
    AND upload_status IN ('reserved', 'uploaded');
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_store_customer_document(
  p_order_number text,
  p_access_token_hash text,
  p_document_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_access_token_hash IS NULL OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     OR p_document_id IS NULL
  THEN RAISE EXCEPTION 'Invalid Store customer document.'; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE order_number = p_order_number
    AND customer_access_token_hash = p_access_token_hash
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Store order not found.'; END IF;
  IF v_order.payment_status IN ('paid', 'authorized', 'partially_refunded', 'refunded')
     OR v_order.order_status IN ('cancelled', 'delivered', 'completed')
  THEN RAISE EXCEPTION 'Documents cannot be removed after payment processing begins.'; END IF;
  IF EXISTS (
    SELECT 1
    FROM public.store_payment_attempts AS attempt
    WHERE attempt.order_id = v_order.id
      AND attempt.state IN (
        'creating',
        'provider_order_created',
        'reconciliation_required'
      )
  ) THEN
    RAISE EXCEPTION 'Documents cannot be removed while payment is processing.';
  END IF;

  UPDATE public.store_customer_documents
  SET upload_status = 'delete_pending'
  WHERE id = p_document_id
    AND order_id = v_order.id
    AND upload_status IN ('reserved', 'uploaded', 'delete_pending');
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_store_customer_documents_removed(
  p_document_ids uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_removed integer;
BEGIN
  IF p_document_ids IS NULL OR cardinality(p_document_ids) > 500 THEN
    RAISE EXCEPTION 'Invalid Store customer document cleanup request.';
  END IF;

  UPDATE public.store_customer_documents
  SET upload_status = 'removed',
      storage_deleted_at = now()
  WHERE id = ANY(p_document_ids)
    AND upload_status = 'delete_pending';
  GET DIAGNOSTICS v_removed = ROW_COUNT;
  RETURN v_removed;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_stale_store_customer_documents(
  p_before timestamptz,
  p_limit integer
)
RETURNS TABLE(document_id uuid, object_path text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  candidate record;
  active_attempt boolean;
BEGIN
  FOR candidate IN
    SELECT document.id, document.order_id, document.upload_status
    FROM public.store_customer_documents AS document
    JOIN public.store_orders AS orders ON orders.id = document.order_id
    WHERE (
        document.upload_status = 'delete_pending'
        OR (
          document.upload_status = 'removed'
          AND (
            document.storage_deleted_at IS NULL
            OR document.storage_deleted_at < p_before
          )
        )
        OR (
          document.upload_status IN ('reserved', 'uploaded')
          AND document.created_at < p_before
          AND orders.created_at < p_before
          AND orders.payment_status IN ('pending', 'failed')
          AND orders.order_status IN ('pending_payment', 'cancelled')
        )
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.store_payment_attempts AS attempt
        WHERE attempt.order_id = orders.id
          AND attempt.state IN (
            'creating',
            'provider_order_created',
            'reconciliation_required'
          )
      )
    ORDER BY document.created_at, document.id
    LIMIT least(greatest(coalesce(p_limit, 1), 1), 500)
    FOR UPDATE OF orders, document SKIP LOCKED
  LOOP
    SELECT EXISTS (
      SELECT 1
      FROM public.store_payment_attempts AS attempt
      WHERE attempt.order_id = candidate.order_id
        AND attempt.state IN (
          'creating',
          'provider_order_created',
          'reconciliation_required'
        )
    ) INTO active_attempt;

    IF active_attempt THEN
      CONTINUE;
    END IF;

    UPDATE public.store_customer_documents AS document
    SET upload_status = 'delete_pending'
    WHERE document.id = candidate.id
      AND document.upload_status = candidate.upload_status
    RETURNING document.id, document.object_path
    INTO document_id, object_path;

    IF FOUND THEN
      RETURN NEXT;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.save_store_customer_service_requirements(text, text, text, text[])
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reserve_store_customer_document_upload(text, text, text, uuid, text, text, bigint, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_store_customer_document_upload(text, text, uuid, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.remove_store_customer_document(text, text, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_store_customer_documents_removed(uuid[])
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_stale_store_customer_documents(timestamptz, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_store_customer_service_requirements(text, text, text, text[])
  TO service_role;
GRANT EXECUTE ON FUNCTION public.reserve_store_customer_document_upload(text, text, text, uuid, text, text, bigint, text)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_store_customer_document_upload(text, text, uuid, text)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.remove_store_customer_document(text, text, uuid)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_store_customer_documents_removed(uuid[])
  TO service_role;
GRANT EXECUTE ON FUNCTION public.list_stale_store_customer_documents(timestamptz, integer)
  TO service_role;

COMMIT;
