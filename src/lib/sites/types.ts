import crypto from 'crypto';

export interface SitePlanoItem {
  id: string;
  nome: string;
  preco: string;
  descricao: string;
  destaque?: boolean;
  textoBotao?: string;
}

export interface SiteFotoItem {
  chave: string;
  rotulo: string;
  url: string;
  alt?: string;
}

export interface SiteTextoItem {
  chave: string;
  rotulo: string;
  valor: string;
}

export interface SiteConfigConteudo {
  whatsapp?: {
    numero?: string;
    mensagemPadrao?: string;
  };
  seoHome?: {
    titulo?: string;
    descricao?: string;
    ogImageUrl?: string;
    palavraChavePrincipal?: string;
  };
  textos?: {
    headline?: string;
    subheadline?: string;
    ctaPrincipal?: string;
    extras?: SiteTextoItem[];
  };
  fotos?: SiteFotoItem[];
  planos?: SitePlanoItem[];
  sobre?: {
    titulo?: string;
    bio?: string;
    fotoUrl?: string;
  };
  contatos?: {
    instagram?: string;
    email?: string;
    endereco?: string;
    horarioAtendimento?: string;
  };
  integracoes?: {
    googleAnalyticsId?: string;
    clarityId?: string;
    metaPixelId?: string;
  };
}

export interface SiteSecaoDetectada {
  id: string;
  rotulo: string;
  ordem: number;
}

export interface ClienteSite {
  id: string;
  agencia_id: string;
  cliente_id: string | null;
  nome: string;
  url_site: string;
  dominios_permitidos: string[];
  site_key: string;
  token_painel: string;
  pin_acesso: string | null;
  config_conteudo: SiteConfigConteudo;
  secoes_detectadas: SiteSecaoDetectada[];
  ativo: boolean;
  criado_em: string;
  atualizado_em: string;
  cliente?: {
    id: string;
    nome: string;
    cor: string | null;
    foto_url: string | null;
  } | null;
}

export type TipoEventoSite =
  | 'pageview'
  | 'whatsapp_click'
  | 'click'
  | 'rage_click'
  | 'section_view';

export type DispositivoSite = 'desktop' | 'mobile';

export interface SitePost {
  id: string;
  site_id: string;
  titulo: string;
  slug: string;
  resumo: string;
  conteudo_markdown: string;
  imagem_capa_url: string | null;
  imagem_capa_alt: string | null;
  palavra_chave_foco: string | null;
  seo_score: number;
  status: 'rascunho' | 'publicado';
  publicado_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface SiteHistoricoItem {
  id: string;
  site_id: string;
  tipo: 'site_conteudo' | 'blog_post';
  resumo: string;
  autor: string;
  snapshot_anterior: Record<string, unknown>;
  criado_em: string;
}

export interface BotaoWhatsappRanking {
  label: string;
  cliques: number;
  percentual: number;
}

export interface SecaoRetencaoItem {
  id: string;
  rotulo: string;
  ordem: number;
  visitantes: number;
  percentual: number;
}

export interface PontoCalor {
  x: number; // 0..100
  y: number; // 0..100
  peso: number;
  rage?: boolean;
  label?: string | null;
}

export function gerarSiteKey(): string {
  return `gs_pub_${crypto.randomBytes(12).toString('hex')}`;
}

export function gerarTokenPainel(): string {
  return crypto.randomBytes(20).toString('base64url');
}

export function gerarSlugPost(titulo: string): string {
  return (
    titulo
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 90) || 'post'
  );
}

export function extrairDominioLimpo(urlOuHost: string): string | null {
  const limpo = urlOuHost.trim();
  if (!limpo) return null;
  try {
    const comProto = /^https?:\/\//i.test(limpo) ? limpo : `https://${limpo}`;
    const u = new URL(comProto);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function dominioPermitido(
  originHeader: string | null,
  urlSite: string,
  extras: string[] = []
): boolean {
  if (!originHeader) return true; // beacon sem Origin ou server-side test
  const origemHost = extrairDominioLimpo(originHeader);
  if (!origemHost) return false;
  if (origemHost === 'localhost' || origemHost === '127.0.0.1') return true;

  const principal = extrairDominioLimpo(urlSite);
  const lista = new Set(
    [principal, ...extras.map((d) => extrairDominioLimpo(d))].filter(
      (x): x is string => !!x
    )
  );
  if (lista.size === 0) return true;
  for (const dom of lista) {
    if (origemHost === dom || origemHost.endsWith(`.${dom}`)) return true;
  }
  return false;
}
