-- ============================================================================
-- GENSBot: Painel Personalizado do Site (Analytics s/ cookies, Heatmap, Editor e Blog SEO)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cliente_sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agencia_id uuid NOT NULL REFERENCES public.agencias(id) ON DELETE CASCADE,
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  nome text NOT NULL,
  url_site text NOT NULL,
  dominios_permitidos text[] NOT NULL DEFAULT '{}',
  site_key text NOT NULL UNIQUE,
  token_painel text NOT NULL UNIQUE,
  pin_acesso text,
  config_conteudo jsonb NOT NULL DEFAULT '{}'::jsonb,
  secoes_detectadas jsonb NOT NULL DEFAULT '[]'::jsonb,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cliente_sites_agencia ON public.cliente_sites(agencia_id);
CREATE INDEX IF NOT EXISTS idx_cliente_sites_cliente ON public.cliente_sites(cliente_id);

CREATE TABLE IF NOT EXISTS public.cliente_site_eventos (
  id bigserial PRIMARY KEY,
  site_id uuid NOT NULL REFERENCES public.cliente_sites(id) ON DELETE CASCADE,
  session_hash text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('pageview', 'whatsapp_click', 'click', 'rage_click', 'section_view')),
  path text NOT NULL DEFAULT '/',
  device text NOT NULL DEFAULT 'desktop' CHECK (device IN ('desktop', 'mobile')),
  x_pct real,
  y_pct real,
  secao_id text,
  elemento_label text,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cliente_site_eventos_site_data
  ON public.cliente_site_eventos(site_id, criado_em DESC);

CREATE INDEX IF NOT EXISTS idx_cliente_site_eventos_site_tipo_data
  ON public.cliente_site_eventos(site_id, tipo, criado_em DESC);

CREATE TABLE IF NOT EXISTS public.cliente_site_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.cliente_sites(id) ON DELETE CASCADE,
  titulo text NOT NULL,
  slug text NOT NULL,
  resumo text NOT NULL DEFAULT '',
  conteudo_markdown text NOT NULL DEFAULT '',
  imagem_capa_url text,
  imagem_capa_alt text,
  palavra_chave_foco text,
  seo_score integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'publicado')),
  publicado_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (site_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_cliente_site_posts_site_status
  ON public.cliente_site_posts(site_id, status, publicado_em DESC);

CREATE TABLE IF NOT EXISTS public.cliente_site_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.cliente_sites(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('site_conteudo', 'blog_post')),
  resumo text NOT NULL,
  autor text NOT NULL DEFAULT 'Cliente',
  snapshot_anterior jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cliente_site_historico_site_data
  ON public.cliente_site_historico(site_id, criado_em DESC);

ALTER TABLE public.cliente_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cliente_site_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cliente_site_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cliente_site_historico ENABLE ROW LEVEL SECURITY;
