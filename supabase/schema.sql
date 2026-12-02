-- Jalankan script ini di Supabase Dashboard -> SQL Editor -> New Query -> Run

create table if not exists public.educhain_records (
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

-- Berikan izin akses tabel ke role anon & authenticated
grant usage on schema public to anon, authenticated;
grant all on table public.educhain_records to anon, authenticated;

-- Aktifkan RLS dengan policy akses untuk aplikasi web
alter table public.educhain_records enable row level security;

drop policy if exists "Allow public access to educhain_records" on public.educhain_records;

create policy "Allow public access to educhain_records"
  on public.educhain_records
  for all
  to anon, authenticated
  using (true)
  with check (true);
