BEGIN;
CREATE TABLE IF NOT EXISTS credentials (
  key_ref uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant text NOT NULL UNIQUE,
  encrypted_key bytea NOT NULL,
  nonce bytea NOT NULL,
  auth_tag bytea NOT NULL,
  key_version integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS shipments (
  tenant text NOT NULL,
  awb text NOT NULL,
  snapshot bytea,
  verified_at timestamptz,
  PRIMARY KEY (tenant, awb)
);
CREATE TABLE IF NOT EXISTS ndr_events (
  tenant text NOT NULL,
  ndr_id text NOT NULL,
  awb text NOT NULL,
  event bytea NOT NULL,
  attempted_at timestamptz NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant, ndr_id),
  FOREIGN KEY (tenant, awb) REFERENCES shipments
);
CREATE TABLE IF NOT EXISTS staff (
  username text PRIMARY KEY,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','operator')),
  tenant text NOT NULL
);
ALTER TABLE staff ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  username text NOT NULL REFERENCES staff,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant text NOT NULL,
  ndr_id text NOT NULL,
  awb text NOT NULL,
  key_ref uuid NOT NULL REFERENCES credentials,
  mode text NOT NULL CHECK (mode IN ('ops','eval')),
  context bytea NOT NULL,
  state text NOT NULL CHECK (state IN ('OPENED','AWAITING_REPLY','COLLECTING',
    'AWAITING_CONFIRMATION','WRITING','RESOLVED','REFUSED','OPTED_OUT','HUMAN',
    'NO_RESPONSE','WRITE_PENDING')),
  revision integer NOT NULL DEFAULT 0,
  owner text REFERENCES staff,
  chat_token_hash text UNIQUE,
  reminder_due timestamptz,
  reminded_at timestamptz,
  handoff_due timestamptz,
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  outcome text,
  FOREIGN KEY (tenant, ndr_id) REFERENCES ndr_events,
  FOREIGN KEY (tenant, awb) REFERENCES shipments
);
CREATE UNIQUE INDEX IF NOT EXISTS operational_ndr ON conversations (tenant,ndr_id) WHERE mode='ops';
CREATE INDEX IF NOT EXISTS conversation_queue ON conversations (tenant,state,opened_at DESC);
CREATE INDEX IF NOT EXISTS reminder_schedule ON conversations (reminder_due) WHERE reminded_at IS NULL;
CREATE INDEX IF NOT EXISTS handoff_schedule ON conversations (handoff_due) WHERE state='AWAITING_REPLY';
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations,
  sequence bigint GENERATED ALWAYS AS IDENTITY,
  role text NOT NULL CHECK (role IN ('agent','operator','customer','reminder','receipt')),
  body bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  request_id text,
  response_ref uuid REFERENCES messages,
  UNIQUE (conversation_id,sequence),
  UNIQUE (conversation_id,request_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_reminder ON messages (conversation_id) WHERE role='reminder';
CREATE TABLE IF NOT EXISTS timeline (
  conversation_id uuid NOT NULL REFERENCES conversations,
  sequence bigint GENERATED ALWAYS AS IDENTITY,
  at timestamptz NOT NULL DEFAULT now(),
  event_type text NOT NULL,
  actor text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (conversation_id,sequence)
);
CREATE TABLE IF NOT EXISTS outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations,
  tenant text NOT NULL,
  awb text NOT NULL,
  decision_revision integer NOT NULL,
  action bytea NOT NULL,
  idempotency_key uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','writing','pending','verified','failed','cancelled')),
  attempts integer NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  evidence bytea,
  UNIQUE (conversation_id,decision_revision),
  FOREIGN KEY (tenant,awb) REFERENCES shipments
);
CREATE UNIQUE INDEX IF NOT EXISTS active_writer ON outbox (tenant,awb) WHERE status IN ('queued','writing','pending');
CREATE INDEX IF NOT EXISTS outbox_schedule ON outbox (due_at) WHERE status IN ('queued','writing','pending');
CREATE TABLE IF NOT EXISTS optouts (
  tenant text NOT NULL,
  customer_fingerprint text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  conversation_id uuid NOT NULL REFERENCES conversations,
  PRIMARY KEY (tenant,customer_fingerprint)
);
CREATE TABLE IF NOT EXISTS brands (
  tenant text NOT NULL,
  brand text NOT NULL,
  policy jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant,brand)
);
CREATE TABLE IF NOT EXISTS usage (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES conversations,
  model text NOT NULL,
  input_tokens integer NOT NULL CHECK (input_tokens >= 0),
  output_tokens integer NOT NULL CHECK (output_tokens >= 0),
  rates jsonb,
  cost_inr numeric(16,6)
);
COMMIT;
