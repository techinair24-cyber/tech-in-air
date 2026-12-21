CREATE SEQUENCE IF NOT EXISTS public.customer_project_number_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.quotation_number_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.invoice_number_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.receipt_number_seq START 1;

CREATE OR REPLACE FUNCTION public.is_tech_in_air_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce((auth.jwt()->'app_metadata'->>'role') = 'admin', false);
$$;

REVOKE ALL ON FUNCTION public.is_tech_in_air_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_tech_in_air_admin() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.site_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (
    slug ~ '^[a-z0-9]+([/-][a-z0-9-]+)*$'
    AND slug !~ '^(admin|api|login|logout|reviews|review|auth|assets|functions)(/|$)'
  ),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  draft_content jsonb NOT NULL DEFAULT '{"sections":[]}'::jsonb CHECK (jsonb_typeof(draft_content) = 'object'),
  published_content jsonb CHECK (published_content IS NULL OR jsonb_typeof(published_content) = 'object'),
  draft_seo jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(draft_seo) = 'object'),
  published_seo jsonb CHECK (published_seo IS NULL OR jsonb_typeof(published_seo) = 'object'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  published_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES public.site_pages(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  seo jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(seo) = 'object'),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version)
);

CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL DEFAULT 'site-media' CHECK (bucket IN ('site-media', 'business-files')),
  object_path text NOT NULL,
  original_filename text NOT NULL CHECK (length(original_filename) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (length(mime_type) <= 120),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  alt_text text NOT NULL DEFAULT '' CHECK (length(alt_text) <= 500),
  folder text NOT NULL DEFAULT 'general' CHECK (length(folder) BETWEEN 1 AND 120),
  is_public boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bucket, object_path)
);

CREATE TABLE IF NOT EXISTS public.service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES public.service_categories(id) ON DELETE SET NULL,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  short_description text NOT NULL DEFAULT '' CHECK (length(short_description) <= 500),
  description text NOT NULL DEFAULT '',
  image_path text,
  features jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(features) = 'array'),
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(faqs) = 'array'),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  enabled boolean NOT NULL DEFAULT true,
  featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '',
  pricing_type text NOT NULL CHECK (pricing_type IN ('starting', 'fixed', 'recurring', 'custom')),
  price_minor bigint CHECK (price_minor IS NULL OR price_minor >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  billing_interval text CHECK (billing_interval IS NULL OR billing_interval IN ('month', 'year')),
  features jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(features) = 'array'),
  limitations jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(limitations) = 'array'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  available boolean NOT NULL DEFAULT true,
  recommended boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_id, slug),
  CHECK (pricing_type <> 'custom' OR price_minor IS NULL)
);

CREATE TABLE IF NOT EXISTS public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  package_id uuid REFERENCES public.service_packages(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '',
  discount_type text NOT NULL CHECK (discount_type IN ('fixed', 'percentage')),
  discount_value integer NOT NULL CHECK (
    discount_value > 0 AND (discount_type <> 'percentage' OR discount_value <= 100)
  ),
  banner_content jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(banner_content) = 'object'),
  terms text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'active', 'inactive', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at),
  CHECK (service_id IS NOT NULL OR package_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  content text NOT NULL CHECK (length(btrim(content)) BETWEEN 1 AND 3000),
  display_location text NOT NULL CHECK (display_location IN ('sitewide', 'home', 'services', 'contact')),
  priority integer NOT NULL DEFAULT 0,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'published', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 160),
  email text CHECK (email IS NULL OR length(email) <= 254),
  phone text CHECK (phone IS NULL OR length(phone) <= 40),
  organization text CHECK (organization IS NULL OR length(organization) <= 200),
  category text NOT NULL DEFAULT 'individual' CHECK (category IN ('individual', 'education', 'business')),
  internal_notes text NOT NULL DEFAULT '',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS customers_email_lower_unique_idx
  ON public.customers (lower(email))
  WHERE email IS NOT NULL AND archived_at IS NULL;

CREATE TABLE IF NOT EXISTS public.enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 1 AND 120),
  email text CHECK (email IS NULL OR length(email) BETWEEN 3 AND 254),
  phone text NOT NULL CHECK (length(btrim(phone)) BETWEEN 5 AND 40),
  organization text NOT NULL DEFAULT '' CHECK (length(organization) <= 200),
  service_requested text NOT NULL CHECK (length(btrim(service_requested)) BETWEEN 1 AND 160),
  requirements text NOT NULL DEFAULT '' CHECK (length(requirements) <= 5000),
  estimated_budget_minor bigint CHECK (estimated_budget_minor IS NULL OR estimated_budget_minor >= 0),
  source text NOT NULL DEFAULT 'website' CHECK (source IN ('website', 'quotation', 'phone', 'whatsapp', 'manual', 'other')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'in_discussion', 'quotation_sent', 'converted', 'closed', 'rejected')),
  assigned_admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  follow_up_at timestamptz,
  converted_customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS enquiries_created_at_idx ON public.enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS enquiries_status_follow_up_idx ON public.enquiries (status, follow_up_at);

CREATE TABLE IF NOT EXISTS public.enquiry_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id uuid NOT NULL REFERENCES public.enquiries(id) ON DELETE CASCADE,
  note text NOT NULL CHECK (length(btrim(note)) BETWEEN 1 AND 4000),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_number text NOT NULL UNIQUE DEFAULT (
    'TIA-' || lpad(nextval('public.customer_project_number_seq')::text, 6, '0')
  ),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  category text NOT NULL DEFAULT 'other' CHECK (length(category) <= 120),
  description text NOT NULL DEFAULT '',
  requirements text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'planning', 'in_progress', 'testing', 'awaiting_customer', 'completed', 'delivered', 'on_hold', 'cancelled')),
  progress_percent integer NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  agreed_price_minor bigint NOT NULL DEFAULT 0 CHECK (agreed_price_minor >= 0),
  advance_amount_minor bigint NOT NULL DEFAULT 0 CHECK (advance_amount_minor >= 0),
  amount_paid_minor bigint NOT NULL DEFAULT 0 CHECK (amount_paid_minor >= 0),
  start_date date,
  expected_completion_date date,
  internal_notes text NOT NULL DEFAULT '',
  delivery_details text NOT NULL DEFAULT '',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expected_completion_date IS NULL OR start_date IS NULL OR expected_completion_date >= start_date)
);

CREATE INDEX IF NOT EXISTS customer_projects_status_due_idx
  ON public.customer_projects (status, expected_completion_date);

CREATE TABLE IF NOT EXISTS public.project_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.customer_projects(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  due_date date,
  completed_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.project_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.customer_projects(id) ON DELETE CASCADE,
  milestone_id uuid REFERENCES public.project_milestones(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'blocked', 'done')),
  due_date date,
  assigned_admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.portfolio_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  category text NOT NULL DEFAULT 'other',
  categories jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(categories) = 'array'),
  description text NOT NULL DEFAULT '',
  technologies jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(technologies) = 'array'),
  image_paths jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(image_paths) = 'array'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  completed_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number text NOT NULL UNIQUE DEFAULT (
    'QUO-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.quotation_number_seq')::text, 6, '0')
  ),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  enquiry_id uuid REFERENCES public.enquiries(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'expired', 'cancelled')),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint NOT NULL DEFAULT 0 CHECK (subtotal_minor >= 0),
  discount_minor bigint NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_basis_points integer NOT NULL DEFAULT 0 CHECK (tax_basis_points BETWEEN 0 AND 10000),
  tax_minor bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL DEFAULT 0 CHECK (total_minor >= 0),
  valid_until date,
  terms_snapshot text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  accepted_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES public.quotations(id) ON DELETE CASCADE,
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 500),
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  discount_minor bigint NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_basis_points integer NOT NULL DEFAULT 0 CHECK (tax_basis_points BETWEEN 0 AND 10000),
  subtotal_minor bigint NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor bigint NOT NULL CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE DEFAULT (
    'INV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0')
  ),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES public.customer_projects(id) ON DELETE SET NULL,
  quotation_id uuid UNIQUE REFERENCES public.quotations(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled')),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint NOT NULL DEFAULT 0 CHECK (subtotal_minor >= 0),
  discount_minor bigint NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_basis_points integer NOT NULL DEFAULT 0 CHECK (tax_basis_points BETWEEN 0 AND 10000),
  tax_minor bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL DEFAULT 0 CHECK (total_minor >= 0),
  amount_paid_minor bigint NOT NULL DEFAULT 0 CHECK (amount_paid_minor >= 0 AND amount_paid_minor <= total_minor),
  invoice_date date NOT NULL DEFAULT current_date,
  due_date date,
  terms_snapshot text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 500),
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  discount_minor bigint NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_basis_points integer NOT NULL DEFAULT 0 CHECK (tax_basis_points BETWEEN 0 AND 10000),
  subtotal_minor bigint NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor bigint NOT NULL CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  sort_order integer NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION public.recalculate_quotation_totals(p_quotation_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  UPDATE public.quotations AS quotation
  SET subtotal_minor = totals.subtotal_minor,
      discount_minor = totals.discount_minor,
      tax_minor = totals.tax_minor,
      total_minor = totals.total_minor,
      updated_at = now()
  FROM (
    SELECT
      coalesce(sum(subtotal_minor), 0)::bigint AS subtotal_minor,
      coalesce(sum(discount_minor), 0)::bigint AS discount_minor,
      coalesce(sum(tax_minor), 0)::bigint AS tax_minor,
      coalesce(sum(total_minor), 0)::bigint AS total_minor
    FROM public.quotation_items
    WHERE quotation_id = p_quotation_id
  ) AS totals
  WHERE quotation.id = p_quotation_id AND quotation.status = 'draft';
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_quotation_item_totals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalculate_quotation_totals(OLD.quotation_id);
    RETURN OLD;
  END IF;
  PERFORM public.recalculate_quotation_totals(NEW.quotation_id);
  IF TG_OP = 'UPDATE' AND OLD.quotation_id IS DISTINCT FROM NEW.quotation_id THEN
    PERFORM public.recalculate_quotation_totals(OLD.quotation_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_quotation_totals_after_item_change
  AFTER INSERT OR UPDATE OR DELETE ON public.quotation_items
  FOR EACH ROW EXECUTE FUNCTION public.sync_quotation_item_totals();

CREATE OR REPLACE FUNCTION public.recalculate_invoice_totals(p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  UPDATE public.invoices AS invoice
  SET subtotal_minor = totals.subtotal_minor,
      discount_minor = totals.discount_minor,
      tax_minor = totals.tax_minor,
      total_minor = totals.total_minor,
      updated_at = now()
  FROM (
    SELECT
      coalesce(sum(subtotal_minor), 0)::bigint AS subtotal_minor,
      coalesce(sum(discount_minor), 0)::bigint AS discount_minor,
      coalesce(sum(tax_minor), 0)::bigint AS tax_minor,
      coalesce(sum(total_minor), 0)::bigint AS total_minor
    FROM public.invoice_items
    WHERE invoice_id = p_invoice_id
  ) AS totals
  WHERE invoice.id = p_invoice_id
    AND invoice.status = 'draft'
    AND invoice.amount_paid_minor = 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_invoice_item_totals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalculate_invoice_totals(OLD.invoice_id);
    RETURN OLD;
  END IF;
  PERFORM public.recalculate_invoice_totals(NEW.invoice_id);
  IF TG_OP = 'UPDATE' AND OLD.invoice_id IS DISTINCT FROM NEW.invoice_id THEN
    PERFORM public.recalculate_invoice_totals(OLD.invoice_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_invoice_totals_after_item_change
  AFTER INSERT OR UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.sync_invoice_item_totals();

CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number text NOT NULL UNIQUE DEFAULT (
    'REC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_number_seq')::text, 6, '0')
  ),
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES public.customer_projects(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  payment_method text NOT NULL CHECK (payment_method IN ('upi', 'bank_transfer', 'cash', 'other')),
  transaction_reference text CHECK (transaction_reference IS NULL OR length(transaction_reference) <= 200),
  paid_at timestamptz NOT NULL DEFAULT now(),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (invoice_id IS NOT NULL OR project_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS payments_method_reference_unique_idx
  ON public.payments (payment_method, transaction_reference)
  WHERE transaction_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS payments_paid_at_idx ON public.payments (paid_at DESC);

CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (length(btrim(category)) BETWEEN 1 AND 120),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 500),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  expense_date date NOT NULL DEFAULT current_date,
  document_path text,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN ('new_enquiry', 'new_review', 'project_deadline', 'follow_up', 'overdue_invoice', 'payment_recorded', 'announcement', 'admin_operation_failed')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  message text NOT NULL DEFAULT '' CHECK (length(message) <= 1000),
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (length(btrim(action)) BETWEEN 1 AND 100),
  entity_type text NOT NULL CHECK (length(btrim(entity_type)) BETWEEN 1 AND 100),
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_.-]{1,100}$'),
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.public_enquiry_rate_limits (
  key_hash text PRIMARY KEY CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0)
);

CREATE OR REPLACE FUNCTION public.set_admin_record_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  table_name text;
  updated_tables text[] := ARRAY[
    'site_pages', 'service_categories', 'services', 'service_packages', 'offers',
    'announcements', 'customers', 'enquiries', 'customer_projects', 'project_tasks',
    'portfolio_projects', 'quotations', 'invoices', 'business_settings'
  ];
BEGIN
  FOREACH table_name IN ARRAY updated_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', table_name);
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_admin_record_updated_at()',
      table_name
    );
  END LOOP;
END;
$$;

CREATE INDEX IF NOT EXISTS site_pages_status_updated_idx ON public.site_pages (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS services_category_status_order_idx ON public.services (category_id, status, sort_order);
CREATE INDEX IF NOT EXISTS service_packages_service_status_order_idx ON public.service_packages (service_id, status, sort_order);
CREATE INDEX IF NOT EXISTS offers_status_window_idx ON public.offers (status, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS announcements_status_window_idx ON public.announcements (status, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS customers_display_name_idx ON public.customers (display_name);
CREATE INDEX IF NOT EXISTS customer_projects_customer_status_idx ON public.customer_projects (customer_id, status);
CREATE INDEX IF NOT EXISTS quotations_customer_created_idx ON public.quotations (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS invoices_customer_status_due_idx ON public.invoices (customer_id, status, due_date);
CREATE INDEX IF NOT EXISTS expenses_date_idx ON public.expenses (expense_date DESC);
CREATE INDEX IF NOT EXISTS activity_logs_created_idx ON public.activity_logs (created_at DESC);

CREATE OR REPLACE FUNCTION public.convert_accepted_quotation_to_invoice(
  p_quotation_id uuid,
  p_due_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_quote public.quotations%ROWTYPE;
  v_invoice_id uuid;
BEGIN
  SELECT * INTO v_quote
  FROM public.quotations
  WHERE id = p_quotation_id
  FOR UPDATE;

  IF NOT FOUND OR v_quote.status <> 'accepted' THEN
    RAISE EXCEPTION 'Only an accepted quotation can be converted to an invoice.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.quotation_items WHERE quotation_id = v_quote.id) THEN
    RAISE EXCEPTION 'The accepted quotation has no line items.';
  END IF;

  INSERT INTO public.invoices (
    customer_id, quotation_id, status, currency, subtotal_minor, discount_minor,
    tax_basis_points, tax_minor, total_minor, invoice_date, due_date, terms_snapshot, notes
  )
  VALUES (
    v_quote.customer_id, v_quote.id, 'issued', v_quote.currency, v_quote.subtotal_minor,
    v_quote.discount_minor, v_quote.tax_basis_points, v_quote.tax_minor, v_quote.total_minor,
    current_date, p_due_date, v_quote.terms_snapshot, v_quote.notes
  )
  RETURNING id INTO v_invoice_id;

  INSERT INTO public.invoice_items (
    invoice_id, description, quantity, unit_price_minor, discount_minor,
    tax_basis_points, subtotal_minor, tax_minor, total_minor, sort_order
  )
  SELECT
    v_invoice_id, description, quantity, unit_price_minor, discount_minor,
    tax_basis_points, subtotal_minor, tax_minor, total_minor, sort_order
  FROM public.quotation_items
  WHERE quotation_id = v_quote.id;

  RETURN v_invoice_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_admin_payment(
  p_invoice_id uuid,
  p_project_id uuid,
  p_customer_id uuid,
  p_amount_minor bigint,
  p_payment_method text,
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
  v_invoice public.invoices%ROWTYPE;
  v_project_id uuid := p_project_id;
  v_payment_id uuid;
  v_currency text := 'INR';
BEGIN
  IF p_amount_minor IS NULL OR p_amount_minor <= 0
    OR p_payment_method NOT IN ('upi', 'bank_transfer', 'cash', 'other')
    OR (p_invoice_id IS NULL AND p_project_id IS NULL)
  THEN
    RAISE EXCEPTION 'A valid payment amount, method, and invoice or project are required.';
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
    transaction_reference, paid_at, notes
  )
  VALUES (
    p_invoice_id, v_project_id, p_customer_id, p_amount_minor, v_currency,
    p_payment_method, nullif(btrim(p_transaction_reference), ''), p_paid_at, coalesce(p_notes, '')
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

CREATE OR REPLACE FUNCTION public.submit_public_enquiry(
  p_key_hash text,
  p_customer_name text,
  p_email text,
  p_phone text,
  p_organization text,
  p_service_requested text,
  p_requirements text,
  p_estimated_budget_minor bigint,
  p_source text DEFAULT 'website'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_request_count integer;
  v_enquiry_id uuid;
BEGIN
  IF p_key_hash IS NULL OR p_key_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid enquiry request.';
  END IF;

  INSERT INTO public.public_enquiry_rate_limits AS rate_limit (key_hash, window_started_at, request_count)
  VALUES (p_key_hash, v_now, 1)
  ON CONFLICT (key_hash) DO UPDATE
  SET window_started_at = CASE
        WHEN rate_limit.window_started_at <= v_now - interval '1 hour' THEN v_now
        ELSE rate_limit.window_started_at
      END,
      request_count = CASE
        WHEN rate_limit.window_started_at <= v_now - interval '1 hour' THEN 1
        ELSE rate_limit.request_count + 1
      END
  RETURNING request_count INTO v_request_count;

  IF v_request_count > 5 THEN
    RETURN jsonb_build_object('accepted', false, 'rateLimited', true);
  END IF;

  IF length(btrim(coalesce(p_customer_name, ''))) NOT BETWEEN 1 AND 120
    OR (nullif(btrim(coalesce(p_email, '')), '') IS NOT NULL AND (
      length(btrim(p_email)) NOT BETWEEN 3 AND 254
      OR p_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    ))
    OR length(btrim(coalesce(p_phone, ''))) NOT BETWEEN 5 AND 40
    OR length(coalesce(p_organization, '')) > 200
    OR length(btrim(coalesce(p_service_requested, ''))) NOT BETWEEN 1 AND 160
    OR length(coalesce(p_requirements, '')) > 5000
    OR (p_estimated_budget_minor IS NOT NULL AND p_estimated_budget_minor < 0)
    OR coalesce(p_source, 'website') NOT IN ('website', 'quotation')
  THEN
    RAISE EXCEPTION 'Please check the enquiry details and try again.';
  END IF;

  INSERT INTO public.enquiries (
    customer_name, email, phone, organization, service_requested, requirements,
    estimated_budget_minor, source
  )
  VALUES (
    btrim(p_customer_name), nullif(lower(btrim(coalesce(p_email, ''))), ''), btrim(p_phone), btrim(coalesce(p_organization, '')),
    btrim(p_service_requested), btrim(coalesce(p_requirements, '')),
    p_estimated_budget_minor, coalesce(p_source, 'website')
  )
  RETURNING id INTO v_enquiry_id;

  INSERT INTO public.notifications (event_type, title, message, entity_type, entity_id)
  VALUES ('new_enquiry', 'New website enquiry', 'A new enquiry was received.', 'enquiry', v_enquiry_id);

  RETURN jsonb_build_object('accepted', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_business_dashboard_summary()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH currencies AS (
    SELECT currency FROM public.payments
    UNION
    SELECT currency FROM public.expenses
    UNION
    SELECT currency FROM public.invoices
    UNION
    SELECT 'INR'::text
  ),
  month_series AS (
    SELECT generate_series(
      date_trunc('month', current_date)::date - interval '11 months',
      date_trunc('month', current_date)::date,
      interval '1 month'
    )::date AS month_start
  ),
  monthly_payments AS (
    SELECT date_trunc('month', paid_at)::date AS month_start, currency, sum(amount_minor)::numeric AS amount
    FROM public.payments
    WHERE paid_at >= date_trunc('month', current_date) - interval '11 months'
    GROUP BY 1, 2
  ),
  monthly_expenses AS (
    SELECT date_trunc('month', expense_date)::date AS month_start, currency, sum(amount_minor)::numeric AS amount
    FROM public.expenses
    WHERE expense_date >= date_trunc('month', current_date) - interval '11 months'
    GROUP BY 1, 2
  ),
  monthly_financials AS (
    SELECT months.month_start, currencies.currency,
      coalesce(payments.amount, 0)::numeric AS revenue_minor,
      coalesce(expenses.amount, 0)::numeric AS expenses_minor
    FROM month_series AS months
    CROSS JOIN currencies
    LEFT JOIN monthly_payments AS payments
      ON payments.month_start = months.month_start AND payments.currency = currencies.currency
    LEFT JOIN monthly_expenses AS expenses
      ON expenses.month_start = months.month_start AND expenses.currency = currencies.currency
  ),
  revenue_totals AS (
    SELECT currency, sum(amount_minor)::numeric AS amount
    FROM public.payments
    GROUP BY currency
  ),
  expense_totals AS (
    SELECT currency, sum(amount_minor)::numeric AS amount
    FROM public.expenses
    GROUP BY currency
  ),
  pending_invoice_totals AS (
    SELECT currency, sum(total_minor - amount_paid_minor)::numeric AS amount
    FROM public.invoices
    WHERE status IN ('issued', 'partially_paid', 'overdue')
      AND total_minor > amount_paid_minor
    GROUP BY currency
  )
  SELECT jsonb_build_object(
    'customers', (SELECT count(*) FROM public.customers WHERE archived_at IS NULL),
    'totalEnquiries', (SELECT count(*) FROM public.enquiries),
    'newEnquiries', (SELECT count(*) FROM public.enquiries WHERE status = 'new'),
    'totalQuotations', (SELECT count(*) FROM public.quotations),
    'acceptedQuotations', (SELECT count(*) FROM public.quotations WHERE status = 'accepted'),
    'issuedInvoices', (
      SELECT count(*) FROM public.invoices
      WHERE status IN ('issued', 'partially_paid', 'paid', 'overdue')
    ),
    'paymentRecords', (SELECT count(*) FROM public.payments),
    'activeProjects', (
      SELECT count(*) FROM public.customer_projects
      WHERE status NOT IN ('completed', 'delivered', 'cancelled') AND archived_at IS NULL
    ),
    'completedProjects', (
      SELECT count(*) FROM public.customer_projects
      WHERE status IN ('completed', 'delivered') AND archived_at IS NULL
    ),
    'upcomingDeadlinesCount', (
      SELECT count(*) FROM public.customer_projects
      WHERE expected_completion_date BETWEEN current_date AND current_date + 7
        AND status NOT IN ('completed', 'delivered', 'cancelled')
        AND archived_at IS NULL
    ),
    'upcomingDeadlines', coalesce((
      SELECT jsonb_agg(deadline_rows.item ORDER BY deadline_rows.expected_completion_date, deadline_rows.project_number)
      FROM (
        SELECT jsonb_build_object(
          'project_number', project_number,
          'name', name,
          'status', status,
          'progress_percent', progress_percent,
          'expected_completion_date', expected_completion_date
        ) AS item, expected_completion_date, project_number
        FROM public.customer_projects
        WHERE expected_completion_date BETWEEN current_date AND current_date + 7
          AND status NOT IN ('completed', 'delivered', 'cancelled')
          AND archived_at IS NULL
        ORDER BY expected_completion_date, project_number
        LIMIT 5
      ) AS deadline_rows
    ), '[]'::jsonb),
    'totalRevenueByCurrency', coalesce((
      SELECT jsonb_agg(jsonb_build_object('currency', currencies.currency, 'amountMinor', coalesce(revenue.amount, 0)) ORDER BY currencies.currency)
      FROM currencies
      LEFT JOIN revenue_totals AS revenue USING (currency)
    ), '[]'::jsonb),
    'totalExpensesByCurrency', coalesce((
      SELECT jsonb_agg(jsonb_build_object('currency', currencies.currency, 'amountMinor', coalesce(expenses.amount, 0)) ORDER BY currencies.currency)
      FROM currencies
      LEFT JOIN expense_totals AS expenses USING (currency)
    ), '[]'::jsonb),
    'netProfitByCurrency', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'currency', currencies.currency,
        'amountMinor', coalesce(revenue.amount, 0) - coalesce(expenses.amount, 0)
      ) ORDER BY currencies.currency)
      FROM currencies
      LEFT JOIN revenue_totals AS revenue USING (currency)
      LEFT JOIN expense_totals AS expenses USING (currency)
    ), '[]'::jsonb),
    'pendingPaymentsByCurrency', coalesce((
      SELECT jsonb_agg(jsonb_build_object('currency', currencies.currency, 'amountMinor', coalesce(pending.amount, 0)) ORDER BY currencies.currency)
      FROM currencies
      LEFT JOIN pending_invoice_totals AS pending USING (currency)
    ), '[]'::jsonb),
    'monthlyFinancials', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'month', to_char(month_start, 'YYYY-MM'),
        'currency', currency,
        'revenueMinor', revenue_minor,
        'expensesMinor', expenses_minor
      ) ORDER BY month_start, currency)
      FROM monthly_financials
    ), '[]'::jsonb),
    'currentMonth', to_char(current_date, 'YYYY-MM'),
    'recentActivity', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', recent.id,
        'action', recent.action,
        'entityType', recent.entity_type,
        'createdAt', recent.created_at
      ) ORDER BY recent.created_at DESC)
      FROM (
        SELECT id, action, entity_type, created_at
        FROM public.activity_logs
        ORDER BY created_at DESC
        LIMIT 5
      ) AS recent
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.convert_accepted_quotation_to_invoice(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_admin_payment(uuid, uuid, uuid, bigint, text, text, timestamptz, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_public_enquiry(text, text, text, text, text, text, text, bigint, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_business_dashboard_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.convert_accepted_quotation_to_invoice(uuid, date) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_admin_payment(uuid, uuid, uuid, bigint, text, text, timestamptz, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_public_enquiry(text, text, text, text, text, text, text, bigint, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_business_dashboard_summary() TO service_role;

DO $$
DECLARE
  table_name text;
  admin_tables text[] := ARRAY[
    'site_pages', 'site_page_versions', 'media_assets', 'service_categories', 'services',
    'service_packages', 'offers', 'announcements', 'customers', 'enquiries', 'enquiry_notes',
    'customer_projects', 'project_milestones', 'project_tasks', 'portfolio_projects',
    'quotations', 'quotation_items', 'invoices', 'invoice_items', 'payments', 'expenses',
    'notifications', 'business_settings', 'public_enquiry_rate_limits'
  ];
BEGIN
  FOREACH table_name IN ARRAY admin_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', table_name);
    EXECUTE format(
      'CREATE POLICY admin_all ON public.%I FOR ALL TO authenticated USING (public.is_tech_in_air_admin()) WITH CHECK (public.is_tech_in_air_admin())',
      table_name
    );
  END LOOP;

  ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public.activity_logs FROM PUBLIC, anon, authenticated;
  GRANT SELECT ON TABLE public.activity_logs TO authenticated;
  GRANT ALL ON TABLE public.activity_logs TO service_role;
  EXECUTE 'CREATE POLICY admin_read ON public.activity_logs
    FOR SELECT TO authenticated USING (public.is_tech_in_air_admin())';
END;
$$;

GRANT SELECT ON TABLE public.service_categories, public.services,
  public.service_packages, public.offers, public.announcements, public.portfolio_projects
  TO anon, authenticated;
GRANT SELECT (id, slug, title, status, published_content, published_seo, published_at, created_at, updated_at)
  ON TABLE public.site_pages TO anon, authenticated;

CREATE POLICY public_read_published_pages ON public.site_pages
  FOR SELECT TO anon, authenticated
  USING (status = 'published' AND published_content IS NOT NULL);
CREATE POLICY public_read_published_categories ON public.service_categories
  FOR SELECT TO anon, authenticated USING (status = 'published');
CREATE POLICY public_read_published_services ON public.services
  FOR SELECT TO anon, authenticated USING (status = 'published' AND enabled);
CREATE POLICY public_read_published_packages ON public.service_packages
  FOR SELECT TO anon, authenticated USING (status = 'published' AND available);
CREATE POLICY public_read_active_offers ON public.offers
  FOR SELECT TO anon, authenticated
  USING (status = 'active' AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now()));
CREATE POLICY public_read_active_announcements ON public.announcements
  FOR SELECT TO anon, authenticated
  USING (status = 'published' AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now()));
CREATE POLICY public_read_published_portfolio ON public.portfolio_projects
  FOR SELECT TO anon, authenticated USING (status = 'published');

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('site-media', 'site-media', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('business-files', 'business-files', false, 20971520, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS admin_upload_site_media ON storage.objects;
CREATE POLICY admin_upload_site_media ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-media' AND public.is_tech_in_air_admin());
DROP POLICY IF EXISTS admin_update_site_media ON storage.objects;
CREATE POLICY admin_update_site_media ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'site-media' AND public.is_tech_in_air_admin())
  WITH CHECK (bucket_id = 'site-media' AND public.is_tech_in_air_admin());
DROP POLICY IF EXISTS admin_delete_site_media ON storage.objects;
CREATE POLICY admin_delete_site_media ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'site-media' AND public.is_tech_in_air_admin());
DROP POLICY IF EXISTS public_read_site_media ON storage.objects;
CREATE POLICY public_read_site_media ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'site-media');
DROP POLICY IF EXISTS admin_manage_business_files ON storage.objects;
CREATE POLICY admin_manage_business_files ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'business-files' AND public.is_tech_in_air_admin())
  WITH CHECK (bucket_id = 'business-files' AND public.is_tech_in_air_admin());

GRANT USAGE, SELECT ON SEQUENCE public.customer_project_number_seq,
  public.quotation_number_seq, public.invoice_number_seq, public.receipt_number_seq,
  public.activity_logs_id_seq
  TO service_role;

INSERT INTO public.site_pages (
  slug, title, status, draft_content, published_content, draft_seo, published_seo, published_at
)
VALUES
  (
    'home',
    'Home',
    'published',
    '{
      "hero": {
        "eyebrow": "Tech In Air",
        "tagline": "Tech Made Simple",
        "title": "Building Intelligent Technology.",
        "description": "We develop intelligent software, AI-powered applications and digital solutions that transform ideas into real-world technology.",
        "primaryCta": {"label": "Let''s Talk", "href": "/contact"},
        "secondaryCta": {"label": "Explore Our Work", "href": "/projects"}
      },
      "sections": [
        {"type":"featured-projects","heading":"Our Featured Projects"},
        {"type":"capabilities","heading":"What We Do"},
        {"type":"solutions","heading":"Solutions Built for You"},
        {"type":"technology-list","heading":"Technologies We Work With"},
        {"type":"reviews","heading":"Customer Reviews"}
      ]
    }'::jsonb,
    '{
      "hero": {
        "eyebrow": "Tech In Air",
        "tagline": "Tech Made Simple",
        "title": "Building Intelligent Technology.",
        "description": "We develop intelligent software, AI-powered applications and digital solutions that transform ideas into real-world technology.",
        "primaryCta": {"label": "Let''s Talk", "href": "/contact"},
        "secondaryCta": {"label": "Explore Our Work", "href": "/projects"}
      },
      "sections": [
        {"type":"featured-projects","heading":"Our Featured Projects"},
        {"type":"capabilities","heading":"What We Do"},
        {"type":"solutions","heading":"Solutions Built for You"},
        {"type":"technology-list","heading":"Technologies We Work With"},
        {"type":"reviews","heading":"Customer Reviews"}
      ]
    }'::jsonb,
    '{"title":"Tech In Air | Building Intelligent Technology","description":"AI, software and digital solutions by Tech In Air."}'::jsonb,
    '{"title":"Tech In Air | Building Intelligent Technology","description":"AI, software and digital solutions by Tech In Air."}'::jsonb,
    now()
  ),
  (
    'about',
    'About Tech In Air',
    'published',
    '{
      "hero":{"heading":"Technology With Purpose.","description":"Tech In Air is an AI and software technology company in Bangalore, helping students, businesses and innovators turn practical ideas into working digital solutions."},
      "mission":{"heading":"Make technology accessible, practical and meaningful.","description":"Our mission is to develop reliable AI-powered software, innovative digital solutions and technical services that help students, businesses and individuals turn ideas into reality."},
      "vision":{"heading":"Become a trusted technology partner for thoughtful innovation.","description":"Our vision is to be recognized for innovation, quality and accessible digital solutions that empower individuals and businesses through artificial intelligence, software development and emerging technologies."}
    }'::jsonb,
    '{
      "hero":{"heading":"Technology With Purpose.","description":"Tech In Air is an AI and software technology company in Bangalore, helping students, businesses and innovators turn practical ideas into working digital solutions."},
      "mission":{"heading":"Make technology accessible, practical and meaningful.","description":"Our mission is to develop reliable AI-powered software, innovative digital solutions and technical services that help students, businesses and individuals turn ideas into reality."},
      "vision":{"heading":"Become a trusted technology partner for thoughtful innovation.","description":"Our vision is to be recognized for innovation, quality and accessible digital solutions that empower individuals and businesses through artificial intelligence, software development and emerging technologies."}
    }'::jsonb,
    '{"title":"About Tech In Air","description":"Learn about Tech In Air, our mission, vision and technology services."}'::jsonb,
    '{"title":"About Tech In Air","description":"Learn about Tech In Air, our mission, vision and technology services."}'::jsonb,
    now()
  ),
  (
    'academic-solutions',
    'Academic Solutions',
    'published',
    '{
      "hero":{"heading":"Turn your academic ideas into working technology.","description":"AI, software and engineering project development with clear planning, technical guidance and demonstration support."},
      "services":[
        {"title":"Project Development","description":"Complete development support for software, AI/ML, IoT and embedded technology projects."},
        {"title":"Project Explanation","description":"Clear technical explanations to help understand the architecture, implementation and working of the project."},
        {"title":"Documentation & Report","description":"Professional project documentation and technical reports prepared around the developed system."},
        {"title":"PPT & Presentation","description":"Professional project presentation material designed for project reviews, demonstrations and academic presentations."},
        {"title":"Project Demo","description":"Demonstration support to present the working project clearly and confidently."},
        {"title":"Hardware Setup","description":"Hardware integration and setup support for IoT, embedded and electronics-based projects."}
      ]
    }'::jsonb,
    '{
      "hero":{"heading":"Turn your academic ideas into working technology.","description":"AI, software and engineering project development with clear planning, technical guidance and demonstration support."},
      "services":[
        {"title":"Project Development","description":"Complete development support for software, AI/ML, IoT and embedded technology projects."},
        {"title":"Project Explanation","description":"Clear technical explanations to help understand the architecture, implementation and working of the project."},
        {"title":"Documentation & Report","description":"Professional project documentation and technical reports prepared around the developed system."},
        {"title":"PPT & Presentation","description":"Professional project presentation material designed for project reviews, demonstrations and academic presentations."},
        {"title":"Project Demo","description":"Demonstration support to present the working project clearly and confidently."},
        {"title":"Hardware Setup","description":"Hardware integration and setup support for IoT, embedded and electronics-based projects."}
      ]
    }'::jsonb,
    '{"title":"Academic Solutions | Tech In Air","description":"Academic software, AI, engineering and project development support."}'::jsonb,
    '{"title":"Academic Solutions | Tech In Air","description":"Academic software, AI, engineering and project development support."}'::jsonb,
    now()
  ),
  (
    'business-solutions',
    'Business Solutions',
    'published',
    '{
      "hero":{"heading":"Digital systems for growing businesses.","description":"Websites, mobile applications, e-commerce solutions and practical automation designed around real business needs."},
      "pricingDisclaimer":"Prices shown are indicative starting prices. Final quotations depend on project requirements, complexity, integrations and delivery scope. Domain registration, hosting, third-party subscriptions, payment gateway charges and applicable taxes may be additional."
    }'::jsonb,
    '{
      "hero":{"heading":"Digital systems for growing businesses.","description":"Websites, mobile applications, e-commerce solutions and practical automation designed around real business needs."},
      "pricingDisclaimer":"Prices shown are indicative starting prices. Final quotations depend on project requirements, complexity, integrations, and delivery scope. Domain registration, hosting, third-party subscriptions, payment gateway charges and applicable taxes may be additional."
    }'::jsonb,
    '{"title":"Business Solutions | Tech In Air","description":"Websites, mobile applications, e-commerce and automation for businesses."}'::jsonb,
    '{"title":"Business Solutions | Tech In Air","description":"Websites, mobile applications, e-commerce and automation for businesses."}'::jsonb,
    now()
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.site_page_versions (page_id, version, status, content, seo)
SELECT id, version, status, published_content, published_seo
FROM public.site_pages
WHERE slug IN ('home', 'about', 'academic-solutions', 'business-solutions')
  AND published_content IS NOT NULL
ON CONFLICT (page_id, version) DO NOTHING;

INSERT INTO public.business_settings (key, value)
VALUES
  ('brand.name', '"Tech In Air"'::jsonb),
  ('brand.tagline', '"Tech Made Simple"'::jsonb),
  ('business.currency', '"INR"'::jsonb),
  ('business.timezone', '"Asia/Kolkata"'::jsonb),
  ('tax.enabled', 'false'::jsonb),
  ('tax.default_basis_points', '0'::jsonb)
ON CONFLICT (key) DO NOTHING;
