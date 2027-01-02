BEGIN;

ALTER TABLE public.customer_profiles
  ADD COLUMN IF NOT EXISTS is_test_account boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.get_public_tech_tools_user_count()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)::bigint
  FROM public.customer_profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE p.account_status = 'active'
    AND p.is_test_account = false
    AND u.email_confirmed_at IS NOT NULL
    AND u.banned_until IS NULL
    AND length(btrim(p.full_name)) BETWEEN 2 AND 120
    AND lower(btrim(p.full_name)) <> 'customer'
    AND p.mobile_phone ~ '^\+[1-9][0-9]{7,14}$'
    AND p.terms_accepted_at IS NOT NULL
    AND p.privacy_accepted_at IS NOT NULL
    AND lower(coalesce(u.raw_app_meta_data->>'is_test_account', '')) NOT IN ('true', '1', 'yes')
    AND lower(coalesce(u.raw_user_meta_data->>'is_test_account', '')) NOT IN ('true', '1', 'yes')
    AND lower(coalesce(u.raw_app_meta_data->>'testing', '')) NOT IN ('true', '1', 'yes')
    AND lower(coalesce(u.raw_user_meta_data->>'testing', '')) NOT IN ('true', '1', 'yes');
$$;

REVOKE ALL ON FUNCTION public.get_public_tech_tools_user_count()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_public_tech_tools_user_count()
TO service_role;

COMMIT;
