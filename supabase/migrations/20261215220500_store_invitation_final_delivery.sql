BEGIN;

CREATE TABLE public.store_invitation_deliverables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.store_orders(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL REFERENCES public.store_order_items(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  file_name text NOT NULL,
  content_type text NOT NULL,
  file_size_bytes bigint NOT NULL,
  content_sha256 text NOT NULL,
  object_path text NOT NULL UNIQUE,
  upload_status text NOT NULL DEFAULT 'reserved',
  is_current boolean NOT NULL DEFAULT false,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  uploaded_at timestamptz,
  CONSTRAINT store_invitation_deliverables_file_name_check
    CHECK (length(btrim(file_name)) BETWEEN 1 AND 255
      AND position('/' IN file_name) = 0
      AND position(chr(92) IN file_name) = 0
      AND file_name !~ '[[:cntrl:]]'),
  CONSTRAINT store_invitation_deliverables_type_check
    CHECK (
      (product_id = 'invitation-animated-video-invitation'
        AND content_type = 'video/mp4'
        AND lower(file_name) ~ '\.mp4$')
      OR
      (product_id <> 'invitation-animated-video-invitation'
        AND (
          (content_type = 'image/jpeg' AND lower(file_name) ~ '\.(jpg|jpeg)$')
          OR (content_type = 'image/png' AND lower(file_name) ~ '\.png$')
          OR (content_type = 'application/pdf' AND lower(file_name) ~ '\.pdf$')
        ))
    ),
  CONSTRAINT store_invitation_deliverables_size_check
    CHECK (file_size_bytes BETWEEN 1 AND 52428800),
  CONSTRAINT store_invitation_deliverables_hash_check
    CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT store_invitation_deliverables_status_check
    CHECK (upload_status IN ('reserved', 'verified', 'superseded', 'rejected')),
  CONSTRAINT store_invitation_deliverables_current_check
    CHECK ((upload_status = 'verified' AND is_current)
      OR (upload_status <> 'verified' AND NOT is_current))
);

CREATE INDEX store_invitation_deliverables_order_idx
  ON public.store_invitation_deliverables(order_id, order_item_id, created_at DESC);
CREATE UNIQUE INDEX store_invitation_deliverables_current_item_idx
  ON public.store_invitation_deliverables(order_item_id)
  WHERE upload_status = 'verified' AND is_current;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'store-invitation-deliverables',
  'store-invitation-deliverables',
  false,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'application/pdf', 'video/mp4']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 52428800,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'application/pdf', 'video/mp4'];

DROP POLICY IF EXISTS store_invitation_deliverables_deny_client_access ON storage.objects;
CREATE POLICY store_invitation_deliverables_deny_client_access
  ON storage.objects
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (bucket_id <> 'store-invitation-deliverables')
  WITH CHECK (bucket_id <> 'store-invitation-deliverables');

REVOKE ALL ON TABLE public.store_invitation_deliverables FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.store_invitation_deliverables TO service_role;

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
     OR p_file_name ~ '[[:cntrl:]/\\]'
     OR p_file_size_bytes IS NULL OR p_file_size_bytes NOT BETWEEN 1 AND 52428800
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
  THEN RAISE EXCEPTION 'Invalid invitation deliverable details.'; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = p_order_id
  FOR UPDATE;
  IF NOT FOUND
     OR v_order.order_status NOT IN ('accepted', 'in_progress', 'ready_for_delivery')
     OR v_order.payment_status NOT IN ('paid', 'free')
     OR v_order.payment_reconciliation_required
     OR (v_order.payment_status = 'free' AND v_order.total_paise <> 0)
  THEN RAISE EXCEPTION 'The Store order is not eligible for invitation fulfillment.'; END IF;

  SELECT * INTO v_item
  FROM public.store_order_items
  WHERE id = p_order_item_id
    AND order_id = p_order_id
    AND category_id = 'invitations'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The invitation order item was not found.'; END IF;

  IF v_item.product_id = 'invitation-animated-video-invitation' THEN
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
    IF v_extension IS NULL OR lower(p_file_name) !~ ('\.' || v_extension || '$') THEN
      RAISE EXCEPTION 'The final invitation file type is not supported.';
    END IF;
  END IF;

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

CREATE OR REPLACE FUNCTION public.admin_complete_store_invitation_deliverable_upload(
  p_deliverable_id uuid,
  p_content_sha256 text,
  p_admin_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deliverable public.store_invitation_deliverables%ROWTYPE;
  v_order public.store_orders%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Administrator authorization is required.';
  END IF;
  SELECT * INTO v_deliverable
  FROM public.store_invitation_deliverables
  WHERE id = p_deliverable_id
    AND upload_status = 'reserved'
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT * INTO v_order
  FROM public.store_orders
  WHERE id = v_deliverable.order_id
  FOR UPDATE;
  IF NOT FOUND
     OR v_order.order_status NOT IN ('accepted', 'in_progress', 'ready_for_delivery')
     OR v_order.payment_status NOT IN ('paid', 'free')
     OR v_order.payment_reconciliation_required
     OR (v_order.payment_status = 'free' AND v_order.total_paise <> 0)
     OR p_admin_user_id IS DISTINCT FROM v_deliverable.uploaded_by
     OR p_content_sha256 IS DISTINCT FROM v_deliverable.content_sha256
  THEN RAISE EXCEPTION 'The invitation upload is no longer eligible for completion.'; END IF;

  UPDATE public.store_invitation_deliverables
  SET upload_status = 'superseded', is_current = false
  WHERE order_item_id = v_deliverable.order_item_id
    AND upload_status = 'verified'
    AND is_current;
  UPDATE public.store_invitation_deliverables
  SET upload_status = 'verified', is_current = true, uploaded_at = now()
  WHERE id = v_deliverable.id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reject_store_invitation_deliverable_upload(
  p_deliverable_id uuid,
  p_admin_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Administrator authorization is required.';
  END IF;
  UPDATE public.store_invitation_deliverables
  SET upload_status = 'rejected', is_current = false
  WHERE id = p_deliverable_id
    AND uploaded_by = p_admin_user_id
    AND upload_status = 'reserved';
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_store_invitation_deliverable_before_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.order_status = 'delivered'
     AND OLD.order_status IS DISTINCT FROM NEW.order_status
     AND EXISTS (
       SELECT 1
       FROM public.store_order_items item
       WHERE item.order_id = NEW.id
         AND item.category_id = 'invitations'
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
  THEN
    RAISE EXCEPTION 'Every invitation item must have a verified final file before delivery.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_orders_require_invitation_deliverables ON public.store_orders;
CREATE TRIGGER store_orders_require_invitation_deliverables
  BEFORE UPDATE OF order_status ON public.store_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_store_invitation_deliverable_before_delivery();

REVOKE ALL ON FUNCTION public.admin_reserve_store_invitation_deliverable_upload(uuid, uuid, text, text, bigint, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_complete_store_invitation_deliverable_upload(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_reject_store_invitation_deliverable_upload(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reserve_store_invitation_deliverable_upload(uuid, uuid, text, text, bigint, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_complete_store_invitation_deliverable_upload(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_reject_store_invitation_deliverable_upload(uuid, uuid) TO service_role;

COMMIT;
