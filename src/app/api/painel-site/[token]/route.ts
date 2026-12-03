import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { agregarEventosDoSite, type EventoBrutoSite } from '@/lib/sites/analytics-aggregator';
import { avaliarSEOPost } from '@/lib/sites/seo-scorer';
import type { SiteSecaoDetectada } from '@/lib/sites/types';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const { searchParams } = new URL(req.url);
  const diasParam = Number(searchParams.get('dias') || '30');
  const dias = diasParam === 7 || diasParam === 90 ? diasParam : 30;

  const { data: site, error } = await supabase
    .from('cliente_sites')
    .select(
      `
      id,
      nome,
      url_site,
      site_key,
      config_conteudo,
      secoes_detectadas,
      pin_acesso,
      ativo,
      atualizado_em,
      cliente:clientes(id, nome, cor, foto_url)
    `
    )
    .eq('token_painel', token)
    .maybeSingle();

  if (error || !site || !site.ativo) {
    return NextResponse.json(
      { error: 'Painel não encontrado ou desativado.' },
      { status: 404 }
    );
  }

  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: eventos }, { data: posts }, { data: historico }] = await Promise.all([
    supabase
      .from('cliente_site_eventos')
      .select(
        'session_hash, tipo, path, device, x_pct, y_pct, secao_id, elemento_label, criado_em'
      )
      .eq('site_id', site.id)
      .gte('criado_em', desde)
      .order('criado_em', { ascending: false })
      .limit(20000),
    supabase
      .from('cliente_site_posts')
      .select('*')
      .eq('site_id', site.id)
      .order('atualizado_em', { ascending: false }),
    supabase
      .from('cliente_site_historico')
      .select('id, site_id, tipo, resumo, autor, criado_em')
      .eq('site_id', site.id)
      .order('criado_em', { ascending: false })
      .limit(30),
  ]);

  const secoesCatalogo: SiteSecaoDetectada[] = Array.isArray(site.secoes_detectadas)
    ? site.secoes_detectadas
    : [];

  const analytics = agregarEventosDoSite(
    (eventos || []) as EventoBrutoSite[],
    secoesCatalogo
  );

  const postsAvaliados = (posts || []).map((p) => {
    const avaliacao = avaliarSEOPost({
      titulo: p.titulo,
      resumo: p.resumo,
      conteudoMarkdown: p.conteudo_markdown,
      palavraChaveFoco: p.palavra_chave_foco,
      imagemCapaUrl: p.imagem_capa_url,
      imagemCapaAlt: p.imagem_capa_alt,
    });
    return {
      ...p,
      seo_score: avaliacao.score,
      seo_avaliacao: avaliacao,
    };
  });

  return NextResponse.json({
    site: {
      id: site.id,
      nome: site.nome,
      url_site: site.url_site,
      site_key: site.site_key,
      config_conteudo: site.config_conteudo || {},
      secoes_detectadas: secoesCatalogo,
      exige_pin: Boolean(site.pin_acesso),
      atualizado_em: site.atualizado_em,
      cliente: site.cliente,
    },
    periodoDias: dias,
    analytics,
    posts: postsAvaliados,
    historico: historico || [],
  });
}
