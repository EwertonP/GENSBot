import { describe, it, expect, vi, beforeEach } from 'vitest';

// Supabase falso que também grava (insert/update), no padrão de ferramentas-saude.test.ts.
const tabelas: Record<string, Record<string, unknown>[]> = {};
const UID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function builder(nome: string) {
  const tabela = (tabelas[nome] ||= []);
  let rows = tabela;
  let op: 'select' | 'insert' | 'update' = 'select';
  let payload: Record<string, unknown> = {};
  const filtros: [string, unknown, 'eq' | 'in'][] = [];
  const aplicar = () => {
    const r = op === 'insert' ? rows : tabela.filter((x) => filtros.every(([c, v, t]) => (t === 'eq' ? x[c] === v : (v as unknown[]).includes(x[c]))));
    if (op === 'update') r.forEach((x) => Object.assign(x, payload));
    return r;
  };
  const chain = {
    select: () => chain,
    insert: (p: Record<string, unknown>) => {
      op = 'insert';
      const linha = { id: UID(900 + tabela.length), ...p };
      tabela.push(linha);
      rows = [linha];
      return chain;
    },
    update: (p: Record<string, unknown>) => {
      op = 'update';
      payload = p;
      return chain;
    },
    eq: (c: string, v: unknown) => (filtros.push([c, v, 'eq']), chain),
    in: (c: string, v: unknown[]) => (filtros.push([c, v, 'in']), chain),
    single: async () => ({ data: aplicar()[0] ?? null, error: null }),
    maybeSingle: async () => ({ data: aplicar()[0] ?? null, error: null }),
    then: (resolve: (v: { data: unknown[]; error: null }) => void) => resolve({ data: aplicar(), error: null }),
  };
  return chain;
}

vi.mock('../supabase', () => ({ supabase: { from: (nome: string) => builder(nome) } }));

import { FERRAMENTAS_CLIENTES } from './ferramentas-clientes';
import { listarFerramentas } from './servidor';

const criar = FERRAMENTAS_CLIENTES.find((f) => f.name === 'criar_cliente')!;
const editar = FERRAMENTAS_CLIENTES.find((f) => f.name === 'editar_cliente')!;
const ctx = { tokenId: 't', clientId: 'c', membroId: UID(1), agenciaId: 'ag1', papel: 'master' as const, nome: 'Dono' };
const ctxMembro = { ...ctx, membroId: UID(2), papel: 'membro' as const };

beforeEach(() => {
  for (const k of Object.keys(tabelas)) delete tabelas[k];
  tabelas.membros = [
    { id: UID(1), agencia_id: 'ag1', ativo: true },
    { id: UID(2), agencia_id: 'ag1', ativo: true },
    { id: UID(3), agencia_id: 'ag2', ativo: true },
  ];
  tabelas.instagram_accounts = [
    { id: UID(10), user_id: UID(1), instagram_user_id: '111', instagram_username: 'clinica', profile_picture_url: 'https://foto/1' },
    { id: UID(11), user_id: UID(3), instagram_user_id: '222', instagram_username: 'outra', profile_picture_url: null },
  ];
  tabelas.clientes = [
    { id: UID(20), agencia_id: 'ag1', nome: 'Dra. Ana', ativo: true },
    { id: UID(21), agencia_id: 'ag2', nome: 'De outra agência', ativo: true },
  ];
});

describe('criar_cliente', () => {
  it('cria na agência do contexto, ignorando agencia_id e campos fora da whitelist', async () => {
    const r = (await criar.executar({ nome: '  Clínica Sol ', posts_mes: 12, agencia_id: 'ag2', token_portal: 'x' }, ctx)) as {
      cliente: Record<string, unknown>;
    };
    expect(r.cliente.agencia_id).toBe('ag1');
    expect(r.cliente.nome).toBe('Clínica Sol');
    expect(r.cliente.posts_mes).toBe(12);
    expect(r.cliente).not.toHaveProperty('token_portal');
  });

  it('só master cadastra', async () => {
    await expect(criar.executar({ nome: 'X' }, ctxMembro)).rejects.toThrow(/master/);
  });

  it('usa a mesma validação da tela', async () => {
    await expect(criar.executar({}, ctx)).rejects.toThrow('Informe o nome do cliente.');
    await expect(criar.executar({ nome: 'X', dia_vencimento: 40 }, ctx)).rejects.toThrow();
    await expect(criar.executar({ nome: 'X', cor: 'azul' }, ctx)).rejects.toThrow();
  });

  it('vincula o Instagram pelo @ e herda a foto', async () => {
    const r = (await criar.executar({ nome: 'X', conta: '@clinica' }, ctx)) as { cliente: Record<string, unknown> };
    expect(r.cliente.instagram_account_id).toBe(UID(10));
    expect(r.cliente.foto_url).toBe('https://foto/1');
  });

  it('recusa conta de Instagram de outra agência', async () => {
    await expect(criar.executar({ nome: 'X', conta: 'outra' }, ctx)).rejects.toThrow(/não está conectada/);
  });

  it('recusa responsável que não é da agência', async () => {
    await expect(criar.executar({ nome: 'X', responsavel_fixo_id: UID(3) }, ctx)).rejects.toThrow(/responsavel_fixo_id/);
    const ok = (await criar.executar({ nome: 'X', responsavel_fixo_id: UID(2) }, ctx)) as { cliente: Record<string, unknown> };
    expect(ok.cliente.responsavel_fixo_id).toBe(UID(2));
  });
});

describe('editar_cliente', () => {
  it('altera só os campos enviados', async () => {
    const r = (await editar.executar({ cliente_id: UID(20), nicho: 'Dermatologia' }, ctx)) as { cliente: Record<string, unknown> };
    expect(r.cliente).toMatchObject({ nome: 'Dra. Ana', nicho: 'Dermatologia', agencia_id: 'ag1' });
  });

  it('arquiva com ativo: false (não apaga)', async () => {
    await editar.executar({ cliente_id: UID(20), ativo: false }, ctx);
    expect(tabelas.clientes.find((c) => c.id === UID(20))).toMatchObject({ ativo: false });
  });

  it('não enxerga cliente de outra agência', async () => {
    await expect(editar.executar({ cliente_id: UID(21), nicho: 'X' }, ctx)).rejects.toThrow(/não encontrado/);
    expect(tabelas.clientes.find((c) => c.id === UID(21))).not.toHaveProperty('nicho');
    await expect(editar.executar({ cliente_id: 'abc', nicho: 'X' }, ctx)).rejects.toThrow(/não encontrado/);
  });

  it('só master edita, e pede ao menos um campo', async () => {
    await expect(editar.executar({ cliente_id: UID(20), nicho: 'X' }, ctxMembro)).rejects.toThrow(/master/);
    await expect(editar.executar({ cliente_id: UID(20) }, ctx)).rejects.toThrow('Nenhum campo para atualizar.');
    await expect(editar.executar({ cliente_id: UID(20), nome: '' }, ctx)).rejects.toThrow('O nome do cliente não pode ficar vazio.');
  });

  it('desvincula o Instagram com conta: null', async () => {
    tabelas.clientes[0].instagram_account_id = UID(10);
    const r = (await editar.executar({ cliente_id: UID(20), conta: null }, ctx)) as { cliente: Record<string, unknown> };
    expect(r.cliente.instagram_account_id).toBeNull();
  });
});

describe('registro', () => {
  it('aparecem no servidor com schema sem campos fora do MCP', () => {
    const nomes = listarFerramentas().map((f) => f.name);
    expect(nomes).toEqual(expect.arrayContaining(['criar_cliente', 'editar_cliente']));
    const props = criar.inputSchema.properties as Record<string, unknown>;
    expect(props).toHaveProperty('nome');
    expect(props).toHaveProperty('conta');
    for (const k of ['whatsapp_grupo_id', 'token_portal', 'instagram_account_id']) expect(props).not.toHaveProperty(k);
  });
});
