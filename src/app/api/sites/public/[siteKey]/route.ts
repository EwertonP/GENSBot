import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=300',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ siteKey: string }> }
) {
  const { siteKey } = await params;

  const { data: site, error } = await supabase
    .from('cliente_sites')
    .select('id, nome, url_site, config_conteudo, ativo, atualizado_em')
    .eq('site_key', siteKey)
    .maybeSingle();

  if (error || !site || !site.ativo) {
    return NextResponse.json(
      { error: 'Site não encontrado.' },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  const { data: posts } = await supabase
    .from('cliente_site_posts')
    .select(
      'id, titulo, slug, resumo, imagem_capa_url, imagem_capa_alt, publicado_em, atualizado_em'
    )
    .eq('site_id', site.id)
    .eq('status', 'publicado')
    .order('publicado_em', { ascending: false })
    .limit(50);

  return NextResponse.json(
    {
      site: {
        nome: site.nome,
        url: site.url_site,
        atualizadoEm: site.atualizado_em,
      },
      conteudo: site.config_conteudo || {},
      posts: posts || [],
    },
    { headers: CORS_HEADERS }
  );
}
