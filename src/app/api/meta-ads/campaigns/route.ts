import { NextResponse } from 'next/server';
import { getContextoAgencia, respostaErro } from '@/lib/clientes-server';
import { exigirMasterOuSocio, normalizarContaAnuncio, tokenMetaAds, verificarConta } from '@/lib/meta-ads/acesso';
import { alterarOrcamentoCampanha, alterarStatusCampanha, listarCampanhas, obterContaDaCampanha } from '@/lib/meta-ads/client';

export async function GET(req: Request) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;

  const adAccountId = normalizarContaAnuncio(new URL(req.url).searchParams.get('adAccountId'));
  if (!adAccountId) return respostaErro('Parâmetro adAccountId é obrigatório e deve ser uma conta de anúncio válida.', 400);

  const bloqueio = await verificarConta(auth.ctx, adAccountId);
  if (bloqueio) return bloqueio;

  const token = tokenMetaAds();
  if (!token) return respostaErro('META_ADS_ACCESS_TOKEN não configurado no servidor.', 503);

  try {
    return NextResponse.json({ ok: true, campanhas: await listarCampanhas(adAccountId, token) });
  } catch (err) {
    console.error('[Meta Ads] Erro nas campanhas:', err instanceof Error ? err.message : err);
    return respostaErro('Erro ao buscar campanhas.', 500);
  }
}

export async function PATCH(req: Request) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const negado = exigirMasterOuSocio(auth.ctx);
  if (negado) return negado;

  let corpo: { campaignId?: unknown; status?: unknown; dailyBudget?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return respostaErro('Corpo inválido.', 400);
  }
  const campaignId = typeof corpo.campaignId === 'string' ? corpo.campaignId.trim() : '';
  if (!/^\d{5,25}$/.test(campaignId)) return respostaErro('campaignId inválido.', 400);

  const token = tokenMetaAds();
  if (!token) return respostaErro('META_ADS_ACCESS_TOKEN não configurado no servidor.', 503);

  try {
    // O id da campanha vem da requisição: descobre de qual conta ela é e confere o acesso a essa conta.
    const conta = await obterContaDaCampanha(campaignId, token);
    const bloqueio = await verificarConta(auth.ctx, conta);
    if (bloqueio) return bloqueio;

    if (corpo.status === 'ACTIVE' || corpo.status === 'PAUSED') await alterarStatusCampanha(campaignId, corpo.status, token);
    if (typeof corpo.dailyBudget === 'number' && corpo.dailyBudget > 0) await alterarOrcamentoCampanha(campaignId, corpo.dailyBudget, token);

    return NextResponse.json({ ok: true, message: 'Campanha atualizada com sucesso.' });
  } catch (err) {
    console.error('[Meta Ads] Erro ao atualizar campanha:', err instanceof Error ? err.message : err);
    return respostaErro('Erro ao atualizar campanha.', 500);
  }
}
