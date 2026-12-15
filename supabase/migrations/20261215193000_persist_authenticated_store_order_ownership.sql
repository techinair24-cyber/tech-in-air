BEGIN;

REVOKE ALL ON FUNCTION public.link_store_order_to_verified_customer(text)
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
