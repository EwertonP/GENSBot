import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ siteKey: string; slug: string }> }
) {
  const { siteKey, slug } = await params;

  const { data: site } = await supabase
    .from('cliente_sites')
    .select('id, ativo')
    .eq('site_key', siteKey)
    .maybeSingle();

  if (!site || !site.ativo) {
    return NextResponse.json(
      { error: 'Site não encontrado.' },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  const { data: post } = await supabase
    .from('cliente_site_posts')
    .select(
      'id, titulo, slug, resumo, conteudo_markdown, imagem_capa_url, imagem_capa_alt, palavra_chave_foco, publicado_em, atualizado_em'
    )
    .eq('site_id', site.id)
    .eq('slug', slug)
    .eq('status', 'publicado')
    .maybeSingle();

  if (!post) {
    return NextResponse.json(
      { error: 'Post não encontrado.' },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  return NextResponse.json({ post }, { headers: CORS_HEADERS });
}
