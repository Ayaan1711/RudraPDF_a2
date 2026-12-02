-- Run this once in the Supabase SQL Editor for the project used by OpenPDF.
-- Every row is private to its owner; only authenticated users can access their own rows.
create table if not exists public.openpdf_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  filename text not null,
  content_base64 text not null,
  annotations jsonb not null default '[]'::jsonb,
  forms jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.openpdf_documents enable row level security;

grant select, insert, update, delete on public.openpdf_documents to authenticated;

drop policy if exists "OpenPDF owners manage their documents" on public.openpdf_documents;
create policy "OpenPDF owners manage their documents"
  on public.openpdf_documents
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
