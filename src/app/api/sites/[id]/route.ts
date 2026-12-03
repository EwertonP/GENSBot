import { NextResponse } from 'next/server';
import { getContextoAgencia, respostaErro } from '@/lib/clientes-server';
import { supabase } from '@/lib/supabase';
import { extrairDominioLimpo, gerarTokenPainel } from '@/lib/sites/types';

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const { membro } = auth.ctx;
  const { id } = await params;

  const body = await req.json().catch(() => ({}));
  const updates: Record<string, unknown> = {
    atualizado_em: new Date().toISOString(),
  };

  if (typeof body.nome === 'string' && body.nome.trim()) {
    updates.nome = body.nome.trim();
  }
  if (typeof body.url_site === 'string' && body.url_site.trim()) {
    const urlNorm = /^https?:\/\//i.test(body.url_site.trim())
      ? body.url_site.trim()
      : `https://${body.url_site.trim()}`;
    const dom = extrairDominioLimpo(urlNorm);
    if (!dom) return respostaErro('URL inválida.', 400);
    updates.url_site = urlNorm;
    updates.dominios_permitidos = Array.isArray(body.dominios_permitidos)
      ? body.dominios_permitidos
      : [dom];
  }
  if ('cliente_id' in body) {
    updates.cliente_id = body.cliente_id || null;
  }
  if (typeof body.ativo === 'boolean') {
    updates.ativo = body.ativo;
  }
  if ('pin_acesso' in body) {
    updates.pin_acesso =
      typeof body.pin_acesso === 'string' && body.pin_acesso.trim()
        ? body.pin_acesso.trim().slice(0, 12)
        : null;
  }
  if (body.regenerar_token === true) {
    updates.token_painel = gerarTokenPainel();
  }

  const { data: atualizado, error } = await supabase
    .from('cliente_sites')
    .update(updates)
    .eq('id', id)
    .eq('agencia_id', membro.agencia_id)
    .select('*, cliente:clientes(id, nome, cor, foto_url)')
    .single();

  if (error || !atualizado) {
    return respostaErro(error?.message || 'Site não encontrado.', 404);
  }

  return NextResponse.json({ site: atualizado });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const { membro } = auth.ctx;
  const { id } = await params;

  const { error } = await supabase
    .from('cliente_sites')
    .delete()
    .eq('id', id)
    .eq('agencia_id', membro.agencia_id);

  if (error) {
    return respostaErro(error.message, 500);
  }

  return NextResponse.json({ ok: true });
}
