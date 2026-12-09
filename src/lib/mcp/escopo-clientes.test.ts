import { describe, it, expect, vi, beforeEach } from 'vitest';

// Prova de que quem não é master não enxerga cliente não liberado pelo MCP.
const tabelas: Record<string, Record<string, unknown>[]> = {};
const UID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function builder(nome: string) {
  const filtros: [string, unknown, 'eq' | 'in' | 'neq'][] = [];
  const chain = {
    select: () => chain,
    eq: (c: string, v: unknown) => (filtros.push([c, v, 'eq']), chain),
    neq: (c: string, v: unknown) => (filtros.push([c, v, 'neq']), chain),
    in: (c: string, v: unknown[]) => (filtros.push([c, v, 'in']), chain),
    or: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: async () => ({ data: aplicar()[0] ?? null, error: null }),
    then: (resolve: (v: { data: unknown[]; error: null }) => void) => resolve({ data: aplicar(), error: null }),
  };
  const aplicar = () =>
    (tabelas[nome] || []).filter((x) =>
      filtros.every(([c, v, t]) => (t === 'eq' ? x[c] === v : t === 'neq' ? x[c] !== v : (v as unknown[]).includes(x[c])))
    );
  return chain;
}

vi.mock('../supabase', () => ({ supabase: { from: (nome: string) => builder(nome) } }));

import { FERRAMENTAS } from './ferramentas';
import { FERRAMENTAS_C14 } from './ferramentas-c14';
import { FERRAMENTAS_C3 } from './ferramentas-c3';
import { processarMensagem } from './servidor';
import { clientePermitido, restringirAosClientes } from './escopo';

const f = (lista: { name: string; executar: (a: never, c: never) => Promise<unknown> }[], nome: string) =>
  lista.find((x) => x.name === nome)!;

const base = { tokenId: 't', clientId: 'c', agenciaId: 'ag1', nome: 'X' };
const master = { ...base, membroId: UID(1), papel: 'master' as const };
const socio = { ...base, membroId: UID(2), papel: 'membro' as const, socio: true, clientesIds: [UID(20)] };
const semVinculo = { ...base, membroId: UID(3), papel: 'membro' as const, socio: true, clientesIds: [] as string[] };

beforeEach(() => {
  for (const k of Object.keys(tabelas)) delete tabelas[k];
  tabelas.membros = [1, 2, 3].map((n) => ({ id: UID(n), agencia_id: 'ag1', ativo: true }));
  tabelas.clientes = [
    { id: UID(20), agencia_id: 'ag1', nome: 'Liberado', ativo: true, instagram_account_id: UID(10) },
    { id: UID(21), agencia_id: 'ag1', nome: 'SóDoFundador', ativo: true, instagram_account_id: UID(11) },
  ];
  tabelas.conteudo_items = [
    { id: UID(30), agencia_id: 'ag1', cliente_id: UID(20), titulo: 'Post A', status: 'planejamento', responsavel_id: UID(2) },
    { id: UID(31), agencia_id: 'ag1', cliente_id: UID(21), titulo: 'Post B', status: 'planejamento', responsavel_id: UID(2) },
  ];
  tabelas.instagram_accounts = [
    { id: UID(10), user_id: UID(1), instagram_user_id: '111', instagram_username: 'liberado' },
    { id: UID(11), user_id: UID(1), instagram_user_id: '222', instagram_username: 'sodofundador' },
  ];
});

describe('escopo de clientes no MCP', () => {
  it('master vê todos os clientes; sócio só o liberado; sem vínculo, nenhum', async () => {
    const listar = f(FERRAMENTAS, 'listar_clientes');
    const nomes = async (c: unknown) => ((await listar.executar({} as never, c as never)) as { clientes: { nome: string }[] }).clientes.map((x) => x.nome);
    expect(await nomes(master)).toEqual(['Liberado', 'SóDoFundador']);
    expect(await nomes(socio)).toEqual(['Liberado']);
    expect(await nomes(semVinculo)).toEqual([]);
  });

  it('ler_cliente de cliente não liberado responde como se não existisse', async () => {
    const ler = f(FERRAMENTAS, 'ler_cliente');
    await expect(ler.executar({ cliente_id: UID(21) } as never, socio as never)).rejects.toThrow(/não encontrado/);
    await expect(ler.executar({ cliente_id: UID(20) } as never, socio as never)).resolves.toBeTruthy();
  });

  it('listar_demandas só traz demandas de clientes liberados', async () => {
    const listar = f(FERRAMENTAS, 'listar_demandas');
    const r = (await listar.executar({} as never, socio as never)) as { demandas: { titulo: string }[] };
    expect(r.demandas.map((d) => d.titulo)).toEqual(['Post A']);
    const vazio = (await listar.executar({} as never, semVinculo as never)) as { demandas: unknown[] };
    expect(vazio.demandas).toEqual([]);
  });

  it('mover demanda de cliente não liberado é negado, mesmo sendo o responsável', async () => {
    const mover = f(FERRAMENTAS, 'mover_etapa');
    await expect(mover.executar({ demanda_id: UID(31), etapa: 'copy' } as never, socio as never)).rejects.toThrow(/não encontrada/);
  });

  it('contas de Instagram: só as dos clientes liberados', async () => {
    const contas = f(FERRAMENTAS_C3, 'listar_contas_instagram');
    const r = (await contas.executar({} as never, socio as never)) as { contas: { username: string }[] };
    expect(r.contas.map((c) => c.username)).toEqual(['liberado']);
    const m = (await contas.executar({} as never, master as never)) as { contas: unknown[] };
    expect(m.contas).toHaveLength(2);
  });

  it('agendar post numa conta não liberada é negado', async () => {
    const agendar = f(FERRAMENTAS_C14, 'agendar_post');
    await expect(
      agendar.executar({ conta: 'sodofundador', confirmar_conta: 'sodofundador', demanda_id: UID(31), tipo: 'IMAGE', data_hora: '2027-12-10T18:00:00-03:00' } as never, socio as never)
    ).rejects.toThrow(/não encontrada|não está conectada/);
  });

  it('colaborador sem a marca de sócio não publica nem agenda', async () => {
    const colab = { ...socio, socio: false };
    const publicar = f(FERRAMENTAS_C14, 'publicar_agora');
    await expect(publicar.executar({ conta: 'liberado', confirmar: true } as never, colab as never)).rejects.toThrow(/sócio/);
  });

  it('CRM é só do master', async () => {
    const r = await processarMensagem(
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'crm_listar_negocios', arguments: {} } },
      socio as never
    );
    expect(JSON.stringify(r)).toContain('restrito');
  });

  it('helpers: falha fechada sem lista carregada', () => {
    expect(clientePermitido({ ...base, membroId: UID(2), papel: 'membro' } as never, UID(20))).toBe(false);
    expect(clientePermitido(master as never, UID(21))).toBe(true);
    const q = { in: vi.fn().mockReturnThis() };
    restringirAosClientes(q as never, semVinculo as never);
    expect(q.in).toHaveBeenCalledWith('cliente_id', ['00000000-0000-0000-0000-000000000000']);
  });
});
