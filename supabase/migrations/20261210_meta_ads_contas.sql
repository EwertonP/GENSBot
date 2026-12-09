-- Vínculo conta de anúncio (Meta Ads) ↔ cliente. Aditiva e idempotente.
-- Antes as rotas de Meta Ads aceitavam qualquer id de conta ou campanha vindo da requisição e usavam,
-- na falta do token de anúncios, o token de Instagram de qualquer cliente. Agora cada conta de anúncio
-- pertence a um cliente e o acesso segue o escopo de clientes do membro (master vê tudo).
-- Sem política de RLS de propósito: só o servidor (service role) lê e escreve.
create table if not exists public.meta_ads_contas (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  -- Sempre com o prefixo act_ (ex.: act_123456789).
  ad_account_id text not null check (ad_account_id ~ '^act_[0-9]+$'),
  nome text,
  criado_em timestamptz not null default now(),
  -- Uma conta de anúncio pertence a UM cliente da agência.
  unique (agencia_id, ad_account_id)
);
alter table public.meta_ads_contas enable row level security;
create index if not exists idx_meta_ads_contas_cliente on public.meta_ads_contas (agencia_id, cliente_id);
