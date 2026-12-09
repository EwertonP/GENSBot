import { NextResponse } from 'next/server';
import { getContextoAgencia, respostaErro } from '@/lib/clientes-server';
import { normalizarContaAnuncio, tokenMetaAds, verificarConta } from '@/lib/meta-ads/acesso';
import { obterMetricasConta } from '@/lib/meta-ads/client';

const PERIODOS = new Set(['today', 'yesterday', 'last_7d', 'last_14d', 'last_30d', 'this_month', 'last_month', 'this_quarter', 'last_quarter', 'this_year', 'last_year', 'maximum']);

export async function GET(req: Request) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const adAccountId = normalizarContaAnuncio(searchParams.get('adAccountId'));
  const datePreset = searchParams.get('datePreset') || 'this_month';
  if (!adAccountId) return respostaErro('Parâmetro adAccountId é obrigatório e deve ser uma conta de anúncio válida.', 400);
  if (!PERIODOS.has(datePreset)) return respostaErro('Período inválido.', 400);

  const bloqueio = await verificarConta(auth.ctx, adAccountId);
  if (bloqueio) return bloqueio;

  const token = tokenMetaAds();
  if (!token) return respostaErro('META_ADS_ACCESS_TOKEN não configurado no servidor.', 503);

  try {
    return NextResponse.json({ ok: true, insights: await obterMetricasConta(adAccountId, token, datePreset) });
  } catch (err) {
    console.error('[Meta Ads] Erro nas métricas:', err instanceof Error ? err.message : err);
    return respostaErro('Erro ao buscar métricas de anúncios.', 500);
  }
}
