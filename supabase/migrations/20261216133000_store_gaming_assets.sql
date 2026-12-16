BEGIN;

CREATE TABLE IF NOT EXISTS public.store_gaming_migration_backup_20261216 AS
SELECT * FROM public.store_customer_documents WITH NO DATA;

INSERT INTO public.store_gaming_migration_backup_20261216
SELECT * FROM public.store_customer_documents;

CREATE TABLE IF NOT EXISTS public.store_gaming_deliverable_migration_backup_20261216 AS
SELECT * FROM public.store_invitation_deliverables WITH NO DATA;

INSERT INTO public.store_gaming_deliverable_migration_backup_20261216
SELECT * FROM public.store_invitation_deliverables;

ALTER TABLE public.store_customer_documents
  DROP CONSTRAINT IF EXISTS store_customer_documents_product_id_check;

ALTER TABLE public.store_customer_documents
  ADD CONSTRAINT store_customer_documents_product_id_check
  CHECK (
    product_id IN (
      'career-fresher-resume',
      'career-linkedin-profile-services',
      'career-resume-review-update-services'
    )
    OR product_id ~ '^invitation-[a-z0-9-]+$'
    OR product_id ~ '^gaming-[a-z0-9-]+$'
  );

ALTER TABLE public.store_invitation_deliverables
  DROP CONSTRAINT IF EXISTS store_invitation_deliverables_type_check;

ALTER TABLE public.store_invitation_deliverables
  ADD CONSTRAINT store_invitation_deliverables_type_check
  CHECK (
    (product_id = 'invitation-animated-video-invitation'
      AND content_type = 'video/mp4'
      AND lower(file_name) ~ '\.mp4$')
    OR
    (product_id ~ '^invitation-[a-z0-9-]+$'
      AND (
        (content_type = 'image/jpeg' AND lower(file_name) ~ '\.(jpg|jpeg)$')
        OR (content_type = 'image/png' AND lower(file_name) ~ '\.png$')
        OR (content_type = 'application/pdf' AND lower(file_name) ~ '\.pdf$')
      ))
    OR
    (product_id ~ '^gaming-[a-z0-9-]+$'
      AND (
        (content_type = 'image/jpeg' AND lower(file_name) ~ '\.(jpg|jpeg)$')
        OR (content_type = 'image/png' AND lower(file_name) ~ '\.png$')
        OR (content_type = 'image/webp' AND lower(file_name) ~ '\.webp$')
      ))
  );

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
       AND p_product_id !~ '^gaming-[a-z0-9-]+$'
     )
     OR p_client_upload_id IS NULL
     OR p_file_name IS NULL
     OR length(btrim(p_file_name)) NOT BETWEEN 1 AND 255
     OR position('/' IN p_file_name) > 0
     OR position(chr(92) IN p_file_name) > 0
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
     OR p_file_size_bytes IS NULL OR p_file_size_bytes NOT BETWEEN 1 AND 10485760
     OR (
       (p_product_id ~ '^invitation-[a-z0-9-]+$'
         OR p_product_id ~ '^gaming-[a-z0-9-]+$')
       AND p_content_type NOT IN ('image/jpeg', 'image/png', 'image/webp')
     )
  THEN RAISE EXCEPTION 'Invalid Store customer document.'; END IF;

  v_extension := CASE p_content_type
    WHEN 'application/pdf' THEN 'pdf'
    WHEN 'application/msword' THEN 'doc'
    WHEN 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' THEN 'docx'
    WHEN 'image/jpeg' THEN CASE WHEN lower(p_file_name) LIKE '%.jpeg' THEN 'jpeg' ELSE 'jpg' END
    WHEN 'image/png' THEN 'png'
    WHEN 'image/webp' THEN 'webp'
    ELSE NULL
  END;
  IF v_extension IS NULL OR lower(p_file_name) NOT LIKE '%.' || v_extension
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
      p_product_id ~ '^gaming-[a-z0-9-]+$'
      OR (
        p_product_id ~ '^invitation-[a-z0-9-]+$'
        AND item.configuration->'photoUploadIds' @> jsonb_build_array(p_client_upload_id::text)
      )
      OR p_product_id IN (
        'career-fresher-resume',
        'career-linkedin-profile-services',
        'career-resume-review-update-services'
      )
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

CREATE OR REPLACE FUNCTION public.admin_reserve_store_invitation_deliverable_upload(
  p_order_id uuid,
  p_order_item_id uuid,
  p_file_name text,
  p_content_type text,
  p_file_size_bytes bigint,
  p_content_sha256 text,
  p_admin_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.store_orders%ROWTYPE;
  v_item public.store_order_items%ROWTYPE;
  v_id uuid;
  v_extension text;
  v_path text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Administrator authorization is required.';
  END IF;
  IF p_order_id IS NULL OR p_order_item_id IS NULL OR p_admin_user_id IS NULL
     OR p_file_name IS NULL OR length(btrim(p_file_name)) NOT BETWEEN 1 AND 255
     OR p_file_name ~ '[[:cntrl]/\\]'
     OR p_file_size_bytes IS NULL OR p_file_size_bytes NOT BETWEEN 1 AND 52428800
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
  THEN RAISE EXCEPTION 'Invalid digital deliverable details.'; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = p_order_id
  FOR UPDATE;
  IF NOT FOUND
     OR v_order.order_status NOT IN ('accepted', 'in_progress', 'ready_for_delivery')
     OR v_order.payment_status NOT IN ('paid', 'free')
     OR v_order.payment_reconciliation_required
     OR (v_order.payment_status = 'free' AND v_order.total_paise <> 0)
  THEN RAISE EXCEPTION 'The Store order is not eligible for digital fulfillment.'; END IF;

  SELECT * INTO v_item
  FROM public.store_order_items
  WHERE id = p_order_item_id
    AND order_id = p_order_id
    AND category_id IN ('invitations', 'gaming')
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The digital order item was not found.'; END IF;

  IF v_item.category_id = 'gaming' THEN
    v_extension := CASE p_content_type
      WHEN 'image/jpeg' THEN CASE WHEN lower(p_file_name) LIKE '%.jpeg' THEN 'jpeg' ELSE 'jpg' END
      WHEN 'image/png' THEN 'png'
      WHEN 'image/webp' THEN 'webp'
      ELSE NULL
    END;
  ELSIF v_item.product_id = 'invitation-animated-video-invitation' THEN
    IF p_content_type <> 'video/mp4' OR lower(p_file_name) !~ '\.mp4$' THEN
      RAISE EXCEPTION 'The animated invitation requires an MP4 file.';
    END IF;
    v_extension := 'mp4';
  ELSE
    v_extension := CASE p_content_type
      WHEN 'image/jpeg' THEN CASE WHEN lower(p_file_name) LIKE '%.jpeg' THEN 'jpeg' ELSE 'jpg' END
      WHEN 'image/png' THEN 'png'
      WHEN 'application/pdf' THEN 'pdf'
      ELSE NULL
    END;
  END IF;
  IF v_extension IS NULL THEN RAISE EXCEPTION 'The final digital file type is not supported.'; END IF;

  v_id := gen_random_uuid();
  v_path := p_order_id::text || '/' || p_order_item_id::text || '/' || v_id::text || '.' || v_extension;
  INSERT INTO public.store_invitation_deliverables (
    id, order_id, order_item_id, product_id, file_name, content_type,
    file_size_bytes, content_sha256, object_path, uploaded_by
  )
  VALUES (
    v_id, p_order_id, p_order_item_id, v_item.product_id, btrim(p_file_name),
    p_content_type, p_file_size_bytes, p_content_sha256, v_path, p_admin_user_id
  );
  RETURN jsonb_build_object('deliverableId', v_id, 'objectPath', v_path);
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_store_invitation_deliverable_before_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.order_status IN ('ready_for_delivery', 'delivered', 'completed')
     AND OLD.order_status IS DISTINCT FROM NEW.order_status
     AND EXISTS (
       SELECT 1
       FROM public.store_order_items item
       WHERE item.order_id = NEW.id
         AND item.category_id IN ('invitations', 'gaming')
         AND NOT EXISTS (
           SELECT 1
           FROM public.store_invitation_deliverables file
           WHERE file.order_id = NEW.id
             AND file.order_item_id = item.id
             AND file.product_id = item.product_id
             AND file.upload_status = 'verified'
             AND file.is_current
         )
     )
  THEN RAISE EXCEPTION 'Verified digital artwork files are required before digital delivery.';
  END IF;
  RETURN NEW;
END;
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'store-invitation-deliverables',
  'store-invitation-deliverables',
  false,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 52428800,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4'];

REVOKE ALL ON TABLE public.store_gaming_migration_backup_20261216 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.store_gaming_deliverable_migration_backup_20261216 FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.store_gaming_migration_backup_20261216 TO service_role;
GRANT ALL ON TABLE public.store_gaming_deliverable_migration_backup_20261216 TO service_role;

COMMIT;
