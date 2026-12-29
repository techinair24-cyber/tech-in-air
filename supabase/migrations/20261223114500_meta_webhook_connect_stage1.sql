BEGIN;

CREATE TABLE IF NOT EXISTS public.tech_in_air_connect_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'meta',
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processing_status text NOT NULL DEFAULT 'received',
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tech_in_air_connect_webhook_events_provider_event_unique
    UNIQUE (provider, provider_event_id),
  CONSTRAINT tech_in_air_connect_webhook_events_event_type_check
    CHECK (event_type IN ('incoming_message', 'delivery_status', 'unknown')),
  CONSTRAINT tech_in_air_connect_webhook_events_status_check
    CHECK (processing_status IN ('received', 'processed', 'ignored'))
);

CREATE TABLE IF NOT EXISTS public.tech_in_air_connect_incoming_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_event_id uuid REFERENCES public.tech_in_air_connect_webhook_events(id) ON DELETE CASCADE,
  meta_message_id text NOT NULL,
  meta_sender_id text,
  meta_recipient_id text,
  message_type text NOT NULL DEFAULT 'unknown',
  message_timestamp text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tech_in_air_connect_incoming_messages_id_unique UNIQUE (meta_message_id)
);

CREATE TABLE IF NOT EXISTS public.tech_in_air_connect_delivery_statuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_event_id uuid REFERENCES public.tech_in_air_connect_webhook_events(id) ON DELETE CASCADE,
  meta_message_id text NOT NULL,
  meta_recipient_id text,
  delivery_status text NOT NULL,
  status_timestamp text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tech_in_air_connect_delivery_status_unique
    UNIQUE (meta_message_id, meta_recipient_id, delivery_status, status_timestamp)
);

ALTER TABLE public.tech_in_air_connect_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tech_in_air_connect_incoming_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tech_in_air_connect_delivery_statuses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.tech_in_air_connect_webhook_events,
  public.tech_in_air_connect_incoming_messages,
  public.tech_in_air_connect_delivery_statuses
FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE
  public.tech_in_air_connect_webhook_events,
  public.tech_in_air_connect_incoming_messages,
  public.tech_in_air_connect_delivery_statuses
TO service_role;

COMMIT;
