/**
 * Quem pode ver e mexer em qual conta de anúncio. A service role ignora o RLS, então a conferência é
 * explícita: o master vê todas as contas que o token alcança; o sócio só as contas vinculadas a
 * clientes que lhe foram liberados; colaborador e portal do cliente não usam Meta Ads.
 * O token vem só de META_ADS_ACCESS_TOKEN (usuário de sistema com ads_read/ads_management): token de
 * Instagram não serve para a Marketing API e o de outro cliente nunca deve ser usado.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { NextResponse } from 'next/server';
import { supabase as serviceSupabase } from '@/lib/supabase';
import { escopoClientes, podeAcessarCliente, respostaErro, type ContextoAgencia } from '@/lib/clientes-server';

export const tokenMetaAds = (): string | null => process.env.META_ADS_ACCESS_TOKEN?.trim() || null;

/** `act_123` ou `123` → `act_123`; qualquer outra coisa → null (nada de montar caminho da Graph API com texto livre). */
export function normalizarContaAnuncio(valor: unknown): string | null {
  const v = typeof valor === 'string' ? valor.trim() : '';
  const m = /^(?:act_)?(\d{5,20})$/.exec(v);
  return m ? `act_${m[1]}` : null;
}

const ehSocio = (ctx: ContextoAgencia) => ctx.membro.papel === 'membro' && (ctx.membro as { socio?: boolean }).socio === true;

/** Master e sócio entram; colaborador e portal do cliente não. */
export function exigirMasterOuSocio(ctx: ContextoAgencia): NextResponse | null {
  if (ctx.membro.papel === 'master' || ehSocio(ctx)) return null;
  return respostaErro('Meta Ads é restrito ao master e aos sócios.', 403);
}

export interface VinculoConta {
  ad_account_id: string;
  cliente_id: string;
  nome: string | null;
}

export async function vinculosDaAgencia(agenciaId: string, db: SupabaseClient = serviceSupabase): Promise<VinculoConta[]> {
  const { data, error } = await db.from('meta_ads_contas').select('ad_account_id, cliente_id, nome').eq('agencia_id', agenciaId);
  if (error) throw new Error(`Não consegui ler os vínculos das contas de anúncio: ${error.message}`);
  return (data as VinculoConta[] | null) ?? [];
}

/**
 * Confere uma conta de anúncio (já normalizada). Devolve null se pode; senão a resposta de erro.
 * Conta sem vínculo só o master alcança; para o sócio ela "não existe" (404), sem dizer que existe.
 */
export async function verificarConta(ctx: ContextoAgencia, adAccountId: string, db: SupabaseClient = serviceSupabase): Promise<NextResponse | null> {
  const negado = exigirMasterOuSocio(ctx);
  if (negado) return negado;
  if (ctx.membro.papel === 'master') return null;

  const { data, error } = await db
    .from('meta_ads_contas')
    .select('cliente_id')
    .eq('agencia_id', ctx.membro.agencia_id)
    .eq('ad_account_id', adAccountId)
    .maybeSingle();
  if (error) return respostaErro('Não consegui conferir o acesso a esta conta de anúncio.', 500);
  const escopo = await escopoClientes(ctx);
  if (!data || !podeAcessarCliente(escopo, (data as { cliente_id: string }).cliente_id)) {
    return respostaErro('Conta de anúncio não encontrada.', 404);
  }
  return null;
}
