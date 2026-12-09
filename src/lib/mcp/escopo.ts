/**
 * Escopo de clientes no MCP. A service role ignora RLS, então toda ferramenta que
 * toca dado de cliente passa por aqui. Master vê tudo; os demais só os clientes
 * liberados em membro_clientes (falha fechada: sem lista carregada = nada).
 */
import { ErroFerramenta } from './ferramentas';
import type { ContextoMcp } from './oauth';

const UUID_NULO = '00000000-0000-0000-0000-000000000000';

/** null = agência inteira (master). */
export function clientesPermitidos(ctx: ContextoMcp): string[] | null {
  return ctx.papel === 'master' ? null : (ctx.clientesIds ?? []);
}

export function clientePermitido(ctx: ContextoMcp, clienteId: string | null | undefined): boolean {
  const ids = clientesPermitidos(ctx);
  return ids === null || (!!clienteId && ids.includes(clienteId));
}

/** Mesma mensagem de "não existe" para não confirmar que o cliente existe. */
export function exigirCliente(ctx: ContextoMcp, clienteId: string | null | undefined, msg = 'Cliente não encontrado nesta agência.') {
  if (!clientePermitido(ctx, clienteId)) throw new ErroFerramenta(msg);
}

/** Restringe uma consulta à coluna do cliente. Master passa direto. */
export function restringirAosClientes<Q extends { in: (col: string, valores: string[]) => Q }>(
  q: Q,
  ctx: ContextoMcp,
  coluna = 'cliente_id'
): Q {
  const ids = clientesPermitidos(ctx);
  if (ids === null) return q;
  return q.in(coluna, ids.length ? ids : [UUID_NULO]);
}

/** Áreas da agência inteira (CRM) e ações de gestão: só master. */
export function exigirMasterAgencia(ctx: ContextoMcp, acao: string) {
  if (ctx.papel !== 'master') throw new ErroFerramenta(`Só o administrador pode ${acao}.`);
}

/** Publicar, agendar e mexer em mídia: master, ou sócio nos clientes liberados. */
export function exigirMasterOuSocio(ctx: ContextoMcp, acao: string) {
  if (ctx.papel !== 'master' && !ctx.socio) throw new ErroFerramenta(`Só o master ou um sócio pode ${acao}.`);
}
