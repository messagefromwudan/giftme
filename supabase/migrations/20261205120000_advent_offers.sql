-- December Advent calendar with a different kind of offer each day (5–31 December 2026).
-- Run once in Supabase → SQL Editor, BEFORE the code that uses it goes live. Safe to run again.
--
-- Adds:
--   * GM-11 "Cutia mister" to the allowed box ids (sold only on 12 December);
--   * orders.buyer_phone_key: last 8 digits of the buyer's phone, to recognise a first order
--     (new_customer) whatever way the number was typed (068 951 000 = +373 68 951 000);
--   * advent_codes: promo codes made in the admin (9.12, 15.12) and vouchers issued after an order
--     (23.12, 31.12);
--   * advent_uses + giftme_claim_advent_use(): atomic limits (the first 5 orders of 14.12, a promo
--     code's 10 uses, a voucher's single use). The key's row is locked while a place is given, so
--     simultaneous orders can never take more places than the limit;
--   * giftme_claim_edition_preferred(): BOX 2027 numbers with a preferred number (16.12).

begin;

-- order_items accepted GM-01 … GM-10: drop that check (whatever its name) and allow GM-11 too.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.order_items'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%box_id%'
  loop
    execute format('alter table public.order_items drop constraint %I', c.conname);
  end loop;
end;
$$;
alter table public.order_items add constraint order_items_box_id_check check (box_id ~ '^GM-(0[1-9]|1[01])$');

-- Returning customers by phone (computed by the database from the order document).
alter table public.orders
  add column if not exists buyer_phone_key text
  generated always as (right(regexp_replace(coalesce(data #>> '{buyer,phone}', ''), '[^0-9]', '', 'g'), 8)) stored;
create index if not exists orders_buyer_phone_key_idx on public.orders (buyer_phone_key);

-- Promo codes and vouchers.
create table if not exists public.advent_codes (
  code             text primary key check (code ~ '^[A-Z0-9-]{4,32}$'),
  kind             text not null check (kind in ('promo', 'voucher')),
  created_at       timestamptz not null default now(),
  advent_date      date,                                 -- promo: the only day it works; voucher: the day that issued it
  max_uses         integer check (max_uses is null or max_uses >= 1),   -- null = no limit
  percent          integer check (percent is null or percent between 1 and 90),
  box_ids          text[],
  valid_from       date,                                 -- voucher: order dates, inclusive
  valid_until      date,
  delivery_from    date,                                 -- voucher: delivery dates, inclusive (optional)
  delivery_until   date,
  source_order_id  text,                                 -- voucher: the order that earned it
  note             text check (note is null or length(note) <= 200),
  check (kind <> 'promo' or advent_date is not null),
  check (kind <> 'voucher' or (percent is not null and valid_from is not null and valid_until is not null))
);

create index if not exists advent_codes_created_idx on public.advent_codes (created_at desc);

-- One row per (limit, order). Keys: 'FIRST:2026-12-14' (first_orders), 'CODE:<code>' (code uses).
create table if not exists public.advent_uses (
  key         text not null,
  order_id    text not null,
  created_at  timestamptz not null default now(),
  primary key (key, order_id)
);

-- One row per key, only to lock it while a place is given out.
create table if not exists public.advent_limits (
  key  text primary key
);

alter table public.advent_codes  enable row level security;
alter table public.advent_uses   enable row level security;
alter table public.advent_limits enable row level security;
revoke all on table public.advent_codes, public.advent_uses, public.advent_limits from anon, authenticated;
grant select, insert, update, delete on table public.advent_codes, public.advent_uses, public.advent_limits to service_role;

-- Gives p_order_id one use of p_key unless p_limit uses are already taken (p_limit null = no limit).
-- Returns true when the order holds a use (also when it already held one), false when full.
-- p_limit = 0 never takes a use: it only answers whether the order already holds one.
create or replace function public.giftme_claim_advent_use(p_key text, p_order_id text, p_limit integer)
returns boolean language plpgsql volatile set search_path = '' as $$
declare
  v_used integer;
begin
  insert into public.advent_limits (key) values (p_key) on conflict (key) do nothing;
  perform 1 from public.advent_limits where key = p_key for update;   -- one claim at a time per key

  if exists (select 1 from public.advent_uses where key = p_key and order_id = p_order_id) then
    return true;
  end if;
  select count(*) into v_used from public.advent_uses where key = p_key;
  if p_limit is not null and v_used >= p_limit then
    return false;
  end if;
  insert into public.advent_uses (key, order_id) values (p_key, p_order_id);
  return true;
end;
$$;

-- Like giftme_claim_edition, but gives p_preferred first when it is free (then the lowest free ones).
create or replace function public.giftme_claim_edition_preferred(p_box_id text, p_order_id text, p_quantity integer, p_preferred integer)
returns integer[] language plpgsql volatile set search_path = '' as $$
declare
  v_total integer;
  v_numbers integer[];
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'quantity must be at least 1';
  end if;
  select total into v_total from public.limited_editions where box_id = p_box_id for update;
  if v_total is null then
    raise exception 'unknown limited edition %', p_box_id;
  end if;

  select array_agg(e.number order by e.number) into v_numbers
    from public.edition_numbers e where e.box_id = p_box_id and e.order_id = p_order_id;
  if v_numbers is not null then
    return v_numbers;
  end if;

  select array_agg(f.n order by f.n) into v_numbers
    from (
      select g.n from generate_series(1, v_total) as g(n)
       where not exists (select 1 from public.edition_numbers e where e.box_id = p_box_id and e.number = g.n)
       order by (g.n = p_preferred) desc, g.n
       limit p_quantity
    ) f;
  if coalesce(array_length(v_numbers, 1), 0) < p_quantity then
    return null;
  end if;

  insert into public.edition_numbers (box_id, number, order_id)
    select p_box_id, x, p_order_id from unnest(v_numbers) as x;
  return v_numbers;
end;
$$;

revoke execute on function
  public.giftme_claim_advent_use(text, text, integer),
  public.giftme_claim_edition_preferred(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function
  public.giftme_claim_advent_use(text, text, integer),
  public.giftme_claim_edition_preferred(text, text, integer, integer)
  to service_role;

commit;
