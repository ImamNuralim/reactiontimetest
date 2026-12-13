-- Jalankan SEKALI di Supabase → SQL Editor.

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  nama        text not null check (length(trim(nama)) between 1 and 100),
  gender      text not null check (gender in ('Laki-laki', 'Perempuan')),
  umur        int  not null check (umur between 15 and 100),
  tahun_masuk int  check (tahun_masuk between 1950 and 2100), -- masa kerja = tahun ini - tahun_masuk
  role        text not null default 'pekerja' check (role in ('admin', 'pekerja')),
  created_at  timestamptz not null default now()
);

create table public.results (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  trials      int[] not null,
  avg         int  not null,
  kategori    text not null,
  created_at  timestamptz not null default now()
);
create index results_worker_created on public.results (worker_id, created_at desc);

-- Rata-rata dan kategori dihitung di database, bukan dipercaya dari browser.
-- Angka 20 percobaan, 5 latihan, dan batas 2000 ms harus sama dengan js/data.js.
create function public.hitung_hasil() returns trigger
language plpgsql set search_path = '' as $$
begin
  if cardinality(new.trials) <> 20
     or exists (select 1 from unnest(new.trials) t where t is null or t < 0 or t > 2000) then
    raise exception 'Data percobaan tidak valid';
  end if;

  select round(avg(t.ms)) into new.avg
  from unnest(new.trials) with ordinality as t (ms, urutan)
  where t.urutan > 5;

  new.kategori := case
    when new.avg < 150  then 'Perlu Ulang Tes'
    when new.avg <= 240 then 'Normal'
    when new.avg <= 410 then 'Kelelahan Ringan'
    when new.avg <= 580 then 'Kelelahan Sedang'
    else 'Kelelahan Berat'
  end;
  return new;
end $$;

create trigger hitung_hasil before insert on public.results
  for each row execute function public.hitung_hasil();

-- security definer supaya cek peran tidak memicu RLS profiles secara berulang.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- HAK AKSES ----------
alter table public.profiles enable row level security;
alter table public.results  enable row level security;

revoke all on public.profiles, public.results from anon, authenticated;
grant select on public.profiles, public.results to authenticated;
grant insert (trials) on public.results to authenticated; -- kolom lain diisi database
grant all on public.profiles, public.results to service_role; -- dipakai api/users.js

create policy "profil sendiri atau admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "hasil sendiri atau admin" on public.results
  for select to authenticated
  using (worker_id = (select auth.uid()) or (select public.is_admin()));

create policy "kirim hasil sendiri" on public.results
  for insert to authenticated
  with check (worker_id = (select auth.uid()));
