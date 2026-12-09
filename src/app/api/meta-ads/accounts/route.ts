import { NextResponse } from 'next/server';
import { escopoClientes, getContextoAgencia, podeAcessarCliente, respostaErro } from '@/lib/clientes-server';
import { supabase as db } from '@/lib/supabase';
import { ehUuid } from '@/lib/clientes';
import { exigirMasterOuSocio, normalizarContaAnuncio, tokenMetaAds, vinculosDaAgencia } from '@/lib/meta-ads/acesso';
import { listarContasAnuncios } from '@/lib/meta-ads/client';

/**
 * Contas de anúncio que o token da agência alcança, já com o cliente de cada uma.
 * Sem `clienteId`: o master vê todas; o sócio só as dos clientes liberados.
 * Com `clienteId`: só as contas desse cliente (e, para o master, as ainda sem cliente, para vincular).
 */
export async function GET(req: Request) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const negado = exigirMasterOuSocio(auth.ctx);
  if (negado) return negado;

  const token = tokenMetaAds();
  if (!token) {
    return NextResponse.json({ ok: true, accounts: [], disponiveis: [], podeVincular: false, message: 'META_ADS_ACCESS_TOKEN não configurado no servidor.' });
  }

  const clienteId = new URL(req.url).searchParams.get('clienteId');
  if (clienteId && !ehUuid(clienteId)) return respostaErro('Cliente inválido.', 400);

  const master = auth.ctx.membro.papel === 'master';
  const escopo = await escopoClientes(auth.ctx);
  if (clienteId && !podeAcessarCliente(escopo, clienteId)) return respostaErro('Cliente não encontrado.', 404);

  try {
    const [todas, vinculos] = await Promise.all([listarContasAnuncios(token), vinculosDaAgencia(auth.ctx.membro.agencia_id, db)]);
    const donoDe = new Map(vinculos.map((v) => [v.ad_account_id, v.cliente_id]));
    const comCliente = todas.map((c) => ({ ...c, clienteId: donoDe.get(c.id) ?? null }));

    const visiveis = comCliente.filter((c) => (clienteId ? c.clienteId === clienteId : master || podeAcessarCliente(escopo, c.clienteId)));
    // Só o master vincula, e só contas ainda sem cliente.
    const disponiveis = master && clienteId ? comCliente.filter((c) => !c.clienteId) : [];
    return NextResponse.json({ ok: true, accounts: visiveis, disponiveis, podeVincular: master });
  } catch (err) {
    console.error('[Meta Ads] Erro ao listar contas:', err instanceof Error ? err.message : err);
    return respostaErro('Erro ao carregar contas de anúncios do Meta Ads.', 500);
  }
}

/** Vincula (ou desvincula, com clienteId nulo) uma conta de anúncio a um cliente. Só o master. */
export async function POST(req: Request) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  if (auth.ctx.membro.papel !== 'master') return respostaErro('Só o master vincula contas de anúncio a clientes.', 403);

  let corpo: { adAccountId?: unknown; clienteId?: unknown; nome?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return respostaErro('Corpo inválido.', 400);
  }
  const conta = normalizarContaAnuncio(corpo.adAccountId);
  if (!conta) return respostaErro('Conta de anúncio inválida.', 400);
  const agenciaId = auth.ctx.membro.agencia_id;

  if (corpo.clienteId === null) {
    const { error } = await db.from('meta_ads_contas').delete().eq('agencia_id', agenciaId).eq('ad_account_id', conta);
    if (error) return respostaErro('Não consegui desvincular a conta.', 500);
    return NextResponse.json({ ok: true });
  }
  if (typeof corpo.clienteId !== 'string' || !ehUuid(corpo.clienteId)) return respostaErro('Cliente inválido.', 400);

  const { data: cliente } = await db.from('clientes').select('id').eq('id', corpo.clienteId).eq('agencia_id', agenciaId).maybeSingle();
  if (!cliente) return respostaErro('Cliente não encontrado.', 404);

  const nome = typeof corpo.nome === 'string' ? corpo.nome.slice(0, 200) : null;
  const { error } = await db
    .from('meta_ads_contas')
    .upsert({ agencia_id: agenciaId, cliente_id: corpo.clienteId, ad_account_id: conta, nome }, { onConflict: 'agencia_id,ad_account_id' });
  if (error) return respostaErro('Não consegui vincular a conta.', 500);
  return NextResponse.json({ ok: true });
}
