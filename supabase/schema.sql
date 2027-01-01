-- World Heritage Spot database. Paste the whole file into the Supabase SQL editor and run it once.
-- Privacy design: nobody reads the tables except their owner. Public pages go through
-- public_profile(), which returns only what the owner chose to show. Email is never exposed.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9][a-z0-9_-]{2,23}$'),
  display_name text check (char_length(display_name) <= 40),
  is_public boolean not null default false,
  date_precision text not null default 'month' check (date_precision in ('day', 'month', 'year')),
  delay_days integer not null default 0 check (delay_days in (0, 7, 30, 90)),
  show_notes boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  site_id integer not null check (site_id > 0),
  visited_on text not null check (visited_on ~ '^[0-9]{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$'),
  note text not null default '' check (char_length(note) <= 300),
  country text check (char_length(country) <= 8),
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);
create index visits_user_idx on public.visits (user_id);

create table public.wishes (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  site_id integer not null check (site_id > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, site_id)
);

-- Keeps one account from filling the free database.
create function public.limit_rows() returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if tg_table_name = 'visits' then
    select count(*) into n from public.visits where user_id = new.user_id;
  else
    select count(*) into n from public.wishes where user_id = new.user_id;
  end if;
  if n >= 5000 then raise exception 'row limit reached'; end if;
  return new;
end $$;
create trigger visits_limit before insert on public.visits for each row execute function public.limit_rows();
create trigger wishes_limit before insert on public.wishes for each row execute function public.limit_rows();

-- A new account gets a random handle. Nothing from the Google profile is copied.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, handle)
  values (new.id, 'traveler-' || substr(md5(new.id::text || clock_timestamp()::text), 1, 8));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.visits enable row level security;
alter table public.wishes enable row level security;

create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "own visits" on public.visits for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own wishes" on public.wishes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.profiles, public.visits, public.wishes from anon, public;
grant select on public.profiles to authenticated;
grant update (handle, display_name, is_public, date_precision, delay_days, show_notes) on public.profiles to authenticated;
grant select, insert, update, delete on public.visits, public.wishes to authenticated;

-- The only public read path. Returns null for a private or unknown handle.
create function public.public_profile(p_handle text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'handle', p.handle,
    'display_name', p.display_name,
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object(
        's', v.site_id,
        'd', case p.date_precision
               when 'day' then v.visited_on
               when 'month' then left(v.visited_on, 7)
               else left(v.visited_on, 4) end,
        'n', case when p.show_notes then v.note else '' end,
        'c', v.country
      ) order by v.visited_on desc)
      from public.visits v
      where v.user_id = p.id
        and not v.is_private
        and v.created_at <= now() - make_interval(days => p.delay_days)
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.handle = lower(p_handle) and p.is_public;
$$;

create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Called by the scheduled job so the free project is not paused.
create function public.ping() returns boolean language sql stable as $$ select true $$;

revoke all on function public.public_profile(text), public.delete_account(), public.ping(),
  public.limit_rows(), public.handle_new_user() from public, anon, authenticated;
grant execute on function public.public_profile(text), public.ping() to anon, authenticated;
grant execute on function public.delete_account() to authenticated;
