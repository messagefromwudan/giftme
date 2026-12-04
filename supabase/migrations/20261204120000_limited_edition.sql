-- Numbered limited editions (first one: GM-10 BOX 2027 · AQUA EDITION, 50 boxes).
-- Run once in Supabase → SQL Editor, BEFORE the code that sells GM-10 goes live. Safe to run again.
--
-- Stock = limited_editions.total minus the numbers taken in edition_numbers. Each confirmed order
-- takes the lowest free numbers, atomically (the edition row is locked while numbers are given out),
-- so two orders can never get the same number. Cancelling an order gives its numbers back.

begin;

-- order_items accepted only GM-01 … GM-09: drop that check (whatever its name) and allow GM-10.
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
alter table public.order_items add constraint order_items_box_id_check check (box_id ~ '^GM-(0[1-9]|10)$');

create table if not exists public.limited_editions (
  box_id      text primary key check (box_id ~ '^GM-(0[1-9]|10)$'),
  total       integer not null check (total between 1 and 10000)
);

-- No foreign key to orders: website orders take their numbers just before the order row is written.
create table if not exists public.edition_numbers (
  box_id       text not null references public.limited_editions (box_id),
  number       integer not null check (number >= 1),
  order_id     text not null,
  assigned_at  timestamptz not null default now(),
  primary key (box_id, number)
);

create index if not exists edition_numbers_order_idx on public.edition_numbers (order_id);

insert into public.limited_editions (box_id, total) values ('GM-10', 50)
on conflict (box_id) do nothing;

alter table public.limited_editions enable row level security;
alter table public.edition_numbers  enable row level security;
revoke all on table public.limited_editions, public.edition_numbers from anon, authenticated;
grant select, insert, update, delete on table public.limited_editions, public.edition_numbers to service_role;

-- Gives p_quantity numbers of p_box_id to p_order_id (the lowest free ones, in order).
-- Returns them, or NULL when not enough are left (nothing is taken then).
-- Idempotent: an order that already holds numbers of this edition gets the same ones back.
create or replace function public.giftme_claim_edition(p_box_id text, p_order_id text, p_quantity integer)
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
       order by g.n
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

-- Gives back every number of p_box_id held by p_order_id (order cancelled). Returns how many.
create or replace function public.giftme_release_edition(p_box_id text, p_order_id text)
returns integer language sql volatile set search_path = '' as $$
  with gone as (
    delete from public.edition_numbers where box_id = p_box_id and order_id = p_order_id returning 1
  )
  select count(*)::integer from gone;
$$;

-- Live stock: total and how many numbers are still free.
create or replace function public.giftme_edition_stock(p_box_id text)
returns table (total integer, remaining integer) language sql stable set search_path = '' as $$
  select l.total,
         greatest(l.total - (select count(*) from public.edition_numbers e where e.box_id = l.box_id), 0)::integer
    from public.limited_editions l
   where l.box_id = p_box_id;
$$;

revoke execute on function
  public.giftme_claim_edition(text, text, integer),
  public.giftme_release_edition(text, text),
  public.giftme_edition_stock(text)
  from public, anon, authenticated;
grant execute on function
  public.giftme_claim_edition(text, text, integer),
  public.giftme_release_edition(text, text),
  public.giftme_edition_stock(text)
  to service_role;

commit;
