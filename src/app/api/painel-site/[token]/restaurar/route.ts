import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const body = await req.json().catch(() => ({}));
  const historicoId = typeof body.historico_id === 'string' ? body.historico_id : '';

  if (!historicoId) {
    return NextResponse.json({ error: 'Histórico inválido.' }, { status: 400 });
  }

  const { data: site } = await supabase
    .from('cliente_sites')
    .select('id, config_conteudo, pin_acesso, ativo')
    .eq('token_painel', token)
    .maybeSingle();

  if (!site || !site.ativo) {
    return NextResponse.json({ error: 'Painel não encontrado.' }, { status: 404 });
  }

  if (site.pin_acesso && body.pin !== site.pin_acesso) {
    return NextResponse.json({ error: 'PIN inválido.' }, { status: 403 });
  }

  const { data: hist } = await supabase
    .from('cliente_site_historico')
    .select('*')
    .eq('id', historicoId)
    .eq('site_id', site.id)
    .maybeSingle();

  if (!hist) {
    return NextResponse.json({ error: 'Versão não encontrada.' }, { status: 404 });
  }

  if (hist.tipo === 'site_conteudo') {
    await supabase.from('cliente_site_historico').insert({
      site_id: site.id,
      tipo: 'site_conteudo',
      resumo: `Restaurou versão anterior (${new Date(hist.criado_em).toLocaleDateString('pt-BR')})`,
      autor: 'Painel do Site',
      snapshot_anterior: site.config_conteudo || {},
    });

    await supabase
      .from('cliente_sites')
      .update({
        config_conteudo: hist.snapshot_anterior || {},
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', site.id);
  } else if (hist.tipo === 'blog_post' && hist.snapshot_anterior?.id) {
    const snap = hist.snapshot_anterior as Record<string, any>;
    await supabase
      .from('cliente_site_posts')
      .update({
        titulo: snap.titulo,
        resumo: snap.resumo,
        conteudo_markdown: snap.conteudo_markdown,
        imagem_capa_url: snap.imagem_capa_url ?? null,
        imagem_capa_alt: snap.imagem_capa_alt ?? null,
        palavra_chave_foco: snap.palavra_chave_foco ?? null,
        seo_score: snap.seo_score ?? 0,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', snap.id)
      .eq('site_id', site.id);
  }

  return NextResponse.json({ ok: true });
}
