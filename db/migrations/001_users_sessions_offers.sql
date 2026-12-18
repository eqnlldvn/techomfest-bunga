-- Up Migration
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  consent_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label text NOT NULL,
  item_price bigint,
  cash_received bigint,
  tenor integer NOT NULL,
  tenor_unit text NOT NULL CHECK (tenor_unit IN ('month', 'day')),
  installment bigint,
  upfront_fee bigint NOT NULL DEFAULT 0,
  recurring_fee bigint NOT NULL DEFAULT 0,
  single_payment boolean NOT NULL DEFAULT false,
  total_repayment bigint,
  late_fee_note text,
  total_paid bigint NOT NULL,
  effective_annual double precision NOT NULL,
  effective_over_1000 boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX offers_user_id_created_at_idx ON offers (user_id, created_at DESC);

-- Down Migration
DROP TABLE offers;
DROP TABLE sessions;
DROP TABLE users;
