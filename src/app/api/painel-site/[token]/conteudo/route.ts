import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import type { SiteConfigConteudo } from '@/lib/sites/types';

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const body = await req.json().catch(() => ({}));

  const { data: site, error: fetchErr } = await supabase
    .from('cliente_sites')
    .select('id, config_conteudo, pin_acesso, ativo')
    .eq('token_painel', token)
    .maybeSingle();

  if (fetchErr || !site || !site.ativo) {
    return NextResponse.json({ error: 'Painel não encontrado.' }, { status: 404 });
  }

  if (site.pin_acesso && body.pin !== site.pin_acesso) {
    return NextResponse.json(
      { error: 'PIN de segurança inválido para publicar alterações.' },
      { status: 403 }
    );
  }

  const novoConteudo =
    body.config_conteudo && typeof body.config_conteudo === 'object'
      ? (body.config_conteudo as SiteConfigConteudo)
      : null;

  if (!novoConteudo) {
    return NextResponse.json({ error: 'Conteúdo inválido.' }, { status: 400 });
  }

  const resumo =
    typeof body.resumo === 'string' && body.resumo.trim()
      ? body.resumo.trim().slice(0, 160)
      : 'Atualizou informações do site';

  const autor =
    typeof body.autor === 'string' && body.autor.trim()
      ? body.autor.trim().slice(0, 60)
      : 'Painel do Site';

  // Grava snapshot anterior no histórico antes de sobrescrever
  await supabase.from('cliente_site_historico').insert({
    site_id: site.id,
    tipo: 'site_conteudo',
    resumo,
    autor,
    snapshot_anterior: site.config_conteudo || {},
  });

  const { data: atualizado, error: updateErr } = await supabase
    .from('cliente_sites')
    .update({
      config_conteudo: novoConteudo,
      atualizado_em: new Date().toISOString(),
    })
    .eq('id', site.id)
    .select('id, config_conteudo, atualizado_em')
    .single();

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, site: atualizado });
}
