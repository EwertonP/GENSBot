import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { avaliarSEOPost } from '@/lib/sites/seo-scorer';
import { gerarSlugPost } from '@/lib/sites/types';

async function validarSiteEToken(token: string, pinEnviado?: string | null) {
  const { data: site } = await supabase
    .from('cliente_sites')
    .select('id, pin_acesso, ativo')
    .eq('token_painel', token)
    .maybeSingle();

  if (!site || !site.ativo) {
    return { ok: false as const, status: 404, error: 'Painel não encontrado.' };
  }
  if (site.pin_acesso && pinEnviado !== site.pin_acesso) {
    return {
      ok: false as const,
      status: 403,
      error: 'PIN de segurança inválido.',
    };
  }
  return { ok: true as const, site };
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const body = await req.json().catch(() => ({}));
  const check = await validarSiteEToken(token, body.pin);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  const titulo = typeof body.titulo === 'string' ? body.titulo.trim() : '';
  if (!titulo) {
    return NextResponse.json({ error: 'Informe o título do post.' }, { status: 400 });
  }

  const slugBase =
    typeof body.slug === 'string' && body.slug.trim()
      ? gerarSlugPost(body.slug)
      : gerarSlugPost(titulo);

  // Garante unicidade do slug dentro do site
  const { data: existente } = await supabase
    .from('cliente_site_posts')
    .select('id')
    .eq('site_id', check.site.id)
    .eq('slug', slugBase)
    .maybeSingle();

  const slug = existente ? `${slugBase}-${Date.now().toString(36).slice(-4)}` : slugBase;
  const resumo = typeof body.resumo === 'string' ? body.resumo.trim() : '';
  const conteudoMarkdown =
    typeof body.conteudo_markdown === 'string' ? body.conteudo_markdown : '';
  const imagemCapaUrl =
    typeof body.imagem_capa_url === 'string' && body.imagem_capa_url.trim()
      ? body.imagem_capa_url.trim()
      : null;
  const imagemCapaAlt =
    typeof body.imagem_capa_alt === 'string' && body.imagem_capa_alt.trim()
      ? body.imagem_capa_alt.trim()
      : null;
  const palavraChaveFoco =
    typeof body.palavra_chave_foco === 'string' && body.palavra_chave_foco.trim()
      ? body.palavra_chave_foco.trim()
      : null;
  const status = body.status === 'publicado' ? 'publicado' : 'rascunho';

  const avaliacao = avaliarSEOPost({
    titulo,
    resumo,
    conteudoMarkdown,
    palavraChaveFoco,
    imagemCapaUrl,
    imagemCapaAlt,
  });

  const agora = new Date().toISOString();
  const { data: criado, error } = await supabase
    .from('cliente_site_posts')
    .insert({
      site_id: check.site.id,
      titulo,
      slug,
      resumo,
      conteudo_markdown: conteudoMarkdown,
      imagem_capa_url: imagemCapaUrl,
      imagem_capa_alt: imagemCapaAlt,
      palavra_chave_foco: palavraChaveFoco,
      seo_score: avaliacao.score,
      status,
      publicado_em: status === 'publicado' ? agora : null,
      atualizado_em: agora,
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (status === 'publicado') {
    await supabase.from('cliente_site_historico').insert({
      site_id: check.site.id,
      tipo: 'blog_post',
      resumo: `Publicou o post "${titulo.slice(0, 80)}"`,
      autor: typeof body.autor === 'string' && body.autor.trim() ? body.autor.trim() : 'Painel do Site',
      snapshot_anterior: { post_id: criado.id, acao: 'criado' },
    });
  }

  return NextResponse.json(
    { post: { ...criado, seo_avaliacao: avaliacao } },
    { status: 201 }
  );
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const body = await req.json().catch(() => ({}));
  const check = await validarSiteEToken(token, body.pin);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  const postId = typeof body.id === 'string' ? body.id : '';
  if (!postId) {
    return NextResponse.json({ error: 'ID do post ausente.' }, { status: 400 });
  }

  const { data: atual } = await supabase
    .from('cliente_site_posts')
    .select('*')
    .eq('id', postId)
    .eq('site_id', check.site.id)
    .maybeSingle();

  if (!atual) {
    return NextResponse.json({ error: 'Post não encontrado.' }, { status: 404 });
  }

  const titulo =
    typeof body.titulo === 'string' && body.titulo.trim()
      ? body.titulo.trim()
      : atual.titulo;
  const slug =
    typeof body.slug === 'string' && body.slug.trim()
      ? gerarSlugPost(body.slug)
      : atual.slug;
  const resumo = typeof body.resumo === 'string' ? body.resumo.trim() : atual.resumo;
  const conteudoMarkdown =
    typeof body.conteudo_markdown === 'string'
      ? body.conteudo_markdown
      : atual.conteudo_markdown;
  const imagemCapaUrl =
    'imagem_capa_url' in body ? body.imagem_capa_url || null : atual.imagem_capa_url;
  const imagemCapaAlt =
    'imagem_capa_alt' in body ? body.imagem_capa_alt || null : atual.imagem_capa_alt;
  const palavraChaveFoco =
    'palavra_chave_foco' in body
      ? body.palavra_chave_foco || null
      : atual.palavra_chave_foco;
  const status =
    body.status === 'publicado' || body.status === 'rascunho'
      ? body.status
      : atual.status;

  const avaliacao = avaliarSEOPost({
    titulo,
    resumo,
    conteudoMarkdown,
    palavraChaveFoco,
    imagemCapaUrl,
    imagemCapaAlt,
  });

  const agora = new Date().toISOString();
  const { data: atualizado, error } = await supabase
    .from('cliente_site_posts')
    .update({
      titulo,
      slug,
      resumo,
      conteudo_markdown: conteudoMarkdown,
      imagem_capa_url: imagemCapaUrl,
      imagem_capa_alt: imagemCapaAlt,
      palavra_chave_foco: palavraChaveFoco,
      seo_score: avaliacao.score,
      status,
      publicado_em:
        status === 'publicado' ? atual.publicado_em || agora : atual.publicado_em,
      atualizado_em: agora,
    })
    .eq('id', atual.id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await supabase.from('cliente_site_historico').insert({
    site_id: check.site.id,
    tipo: 'blog_post',
    resumo:
      status === 'publicado' && atual.status !== 'publicado'
        ? `Publicou o post "${titulo.slice(0, 80)}"`
        : `Atualizou o post "${titulo.slice(0, 80)}"`,
    autor: typeof body.autor === 'string' && body.autor.trim() ? body.autor.trim() : 'Painel do Site',
    snapshot_anterior: atual,
  });

  return NextResponse.json({ post: { ...atualizado, seo_avaliacao: avaliacao } });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const { searchParams } = new URL(req.url);
  const postId = searchParams.get('id');
  const pin = searchParams.get('pin');

  const check = await validarSiteEToken(token, pin);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }
  if (!postId) {
    return NextResponse.json({ error: 'ID ausente.' }, { status: 400 });
  }

  const { error } = await supabase
    .from('cliente_site_posts')
    .delete()
    .eq('id', postId)
    .eq('site_id', check.site.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
