BEGIN;

ALTER TABLE public.store_customer_documents
  ADD COLUMN order_item_id uuid REFERENCES public.store_order_items(id) ON DELETE CASCADE;

UPDATE public.store_customer_documents document
SET order_item_id = (
  SELECT item.id
  FROM public.store_order_items item
  WHERE item.order_id = document.order_id
    AND item.product_id = document.product_id
    AND (
      document.product_id !~ '^invitation-[a-z0-9-]+$'
      OR item.configuration->'photoUploadIds' @> jsonb_build_array(document.client_upload_id::text)
    )
  ORDER BY item.created_at, item.id
  LIMIT 1
)
WHERE document.order_item_id IS NULL;

DROP INDEX IF EXISTS public.store_customer_documents_active_hash_idx;
CREATE UNIQUE INDEX store_customer_documents_active_service_hash_idx
  ON public.store_customer_documents(order_id, product_id, content_sha256)
  WHERE upload_status IN ('reserved', 'uploaded')
    AND product_id !~ '^invitation-[a-z0-9-]+$';
CREATE UNIQUE INDEX store_customer_documents_active_invitation_hash_idx
  ON public.store_customer_documents(order_id, order_item_id, product_id, content_sha256)
  WHERE upload_status IN ('reserved', 'uploaded')
    AND product_id ~ '^invitation-[a-z0-9-]+$';

ALTER TABLE public.store_customer_documents
  DROP CONSTRAINT store_customer_documents_product_id_check,
  DROP CONSTRAINT store_customer_documents_content_type_check;

ALTER TABLE public.store_customer_documents
  ADD CONSTRAINT store_customer_documents_product_id_check
    CHECK (
      product_id IN (
        'career-fresher-resume',
        'career-linkedin-profile-services',
        'career-resume-review-update-services'
      )
      OR product_id ~ '^invitation-[a-z0-9-]+$'
    ),
  ADD CONSTRAINT store_customer_documents_content_type_check
    CHECK (content_type IN (
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png',
      'image/webp'
    ));

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp'
]
WHERE id = 'store-customer-documents';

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
  v_order_item_id uuid;
  v_extension text;
  v_active_count integer;
BEGIN
  IF p_order_number IS NULL OR p_order_number !~ '^TIA-[A-F0-9]{32}$'
     OR p_access_token_hash IS NULL OR p_access_token_hash !~ '^[0-9a-f]{64}$'
     OR p_product_id IS NULL
     OR (
       p_product_id NOT IN (
         'career-fresher-resume',
         'career-linkedin-profile-services',
         'career-resume-review-update-services'
       )
       AND p_product_id !~ '^invitation-[a-z0-9-]+$'
     )
     OR p_client_upload_id IS NULL
     OR p_file_name IS NULL
     OR length(btrim(p_file_name)) NOT BETWEEN 1 AND 255
     OR position('/' IN p_file_name) > 0
     OR position(chr(92) IN p_file_name) > 0
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
     OR p_file_size_bytes IS NULL OR p_file_size_bytes NOT BETWEEN 1 AND 10485760
     OR (
       p_product_id ~ '^invitation-[a-z0-9-]+$'
       AND p_content_type NOT IN ('image/jpeg', 'image/png', 'image/webp')
     )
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
    WHEN 'image/webp' THEN 'webp'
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
  SELECT item.id INTO v_order_item_id
  FROM public.store_order_items item
  WHERE item.order_id = v_order.id
    AND item.product_id = p_product_id
    AND (
      p_product_id !~ '^invitation-[a-z0-9-]+$'
      OR item.configuration->'photoUploadIds' @> jsonb_build_array(p_client_upload_id::text)
    )
  ORDER BY item.created_at, item.id
  LIMIT 1
  FOR UPDATE;
  IF v_order_item_id IS NULL THEN
    RAISE EXCEPTION 'The selected service does not belong to this order or upload.';
  END IF;

  SELECT * INTO v_document
  FROM public.store_customer_documents
  WHERE order_id = v_order.id
    AND client_upload_id = p_client_upload_id
  FOR UPDATE;
  IF FOUND THEN
    IF v_document.product_id <> p_product_id
       OR v_document.order_item_id IS DISTINCT FROM v_order_item_id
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
    AND (
      p_product_id !~ '^invitation-[a-z0-9-]+$'
      OR order_item_id = v_order_item_id
    )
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
    order_id, order_item_id, product_id, client_upload_id, file_name, content_type,
    file_size_bytes, content_sha256, object_path
  )
  VALUES (
    v_order.id, v_order_item_id, p_product_id, p_client_upload_id, btrim(p_file_name),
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

COMMIT;
