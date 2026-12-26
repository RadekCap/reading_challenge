-- Run in the Supabase SQL Editor. Disable public sign-ups and create the four
-- accounts listed in README.md with confirmed placeholder email addresses.

create or replace function public.my_person()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case lower(auth.jwt() ->> 'email')
    when 'tata@reading-challenge.example' then 'Táta'
    when 'mama@reading-challenge.example' then 'Máma'
    when 'evca@reading-challenge.example' then 'Evča'
    when 'jitka@reading-challenge.example' then 'Jitka'
    else null
  end;
$$;

revoke all on function public.my_person() from public, anon;
grant execute on function public.my_person() to authenticated;

create table if not exists public.reading_days (
  day date not null check (day between date '2026-12-25' and date '2026-12-31'),
  person text not null check (person in ('Táta', 'Máma', 'Evča', 'Jitka')),
  minutes integer not null check (minutes in (0, 15, 30)),
  updated_at timestamptz not null default now(),
  primary key (day, person)
);

alter table public.reading_days enable row level security;

drop policy if exists "Family can read reading days" on public.reading_days;
create policy "Family can read reading days"
  on public.reading_days for select to authenticated using (public.my_person() is not null);

drop policy if exists "Family can add reading days" on public.reading_days;
create policy "Family can add reading days"
  on public.reading_days for insert to authenticated with check (
    person = public.my_person()
    and day between (now() at time zone 'Europe/Prague')::date - 1
                and (now() at time zone 'Europe/Prague')::date
  );

drop policy if exists "Family can update reading days" on public.reading_days;
create policy "Family can update reading days"
  on public.reading_days for update to authenticated
  using (
    person = public.my_person()
    and day between (now() at time zone 'Europe/Prague')::date - 1
                and (now() at time zone 'Europe/Prague')::date
  )
  with check (
    person = public.my_person()
    and day between (now() at time zone 'Europe/Prague')::date - 1
                and (now() at time zone 'Europe/Prague')::date
  );

grant select, insert, update on public.reading_days to authenticated;
