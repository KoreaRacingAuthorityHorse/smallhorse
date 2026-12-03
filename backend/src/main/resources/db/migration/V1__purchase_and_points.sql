create schema if not exists racing;

create table if not exists racing.bet_purchase (
  purchase_id uuid primary key,
  user_id bigint not null,
  idempotency_key varchar(100) not null,
  request_hash char(64) not null,
  race_id bigint not null references racing.race(race_id),
  race_key text not null,
  race_kind text not null check (race_kind = 'upcoming'),
  bet_kind text,
  total_stake bigint not null check (total_stake > 0),
  status text not null default 'PENDING' check (status in ('PENDING','SETTLED','REFUNDED')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index if not exists ix_bet_purchase_user_race on racing.bet_purchase(user_id, race_id, created_at desc);

create table if not exists racing.point_ledger (
  ledger_id bigserial primary key,
  user_id bigint not null,
  delta bigint not null,
  balance_after bigint not null check (balance_after >= 0),
  transaction_type text not null,
  reference_type text not null,
  reference_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, transaction_type, reference_type, reference_id)
);
create index if not exists ix_point_ledger_user_created on racing.point_ledger(user_id, created_at desc, ledger_id desc);
