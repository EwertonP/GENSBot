import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ contexto: vi.fn(), escopo: vi.fn(), listar: vi.fn(), vinculos: vi.fn(), cliente: vi.fn(), upserts: [] as unknown[], deletes: [] as unknown[] }));

vi.mock('@/lib/clientes-server', () => ({
  getContextoAgencia: h.contexto,
  respostaErro: (erro: string, status: number) => Response.json({ error: erro }, { status }),
  escopoClientes: h.escopo,
  podeAcessarCliente: (e: { total: boolean; ids?: string[] }, id: string | null) => e.total || (!!id && !!e.ids?.includes(id)),
}));
vi.mock('@/lib/clientes', () => ({ ehUuid: (v: string) => /^[0-9a-f-]{36}$/.test(v) }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (t: string) => {
      const c: Record<string, unknown> = {
        select: () => c,
        eq: () => c,
        maybeSingle: async () => ({ data: t === 'clientes' ? h.cliente() : null }),
        upsert: async (x: unknown) => (h.upserts.push(x), { error: null }),
        delete: () => ({ eq: () => ({ eq: async () => (h.deletes.push(1), { error: null }) }) }),
      };
      return c;
    },
  },
}));
vi.mock('@/lib/meta-ads/acesso', async () => {
  const real = await vi.importActual<typeof import('@/lib/meta-ads/acesso')>('@/lib/meta-ads/acesso');
  return { ...real, vinculosDaAgencia: h.vinculos };
});
vi.mock('@/lib/meta-ads/client', () => ({ listarContasAnuncios: h.listar }));

import { GET, POST } from './route';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const como = (papel: string, socio = false) => h.contexto.mockResolvedValue({ ok: true, ctx: { membro: { papel, socio, agencia_id: 'ag1' } } });
const conta = (id: string) => ({ id, accountId: id.slice(4), name: id, accountStatus: 1, currency: 'BRL', timezoneName: 'x' });

beforeEach(() => {
  vi.clearAllMocks();
  h.upserts.length = 0;
  h.deletes.length = 0;
  vi.stubEnv('META_ADS_ACCESS_TOKEN', 'tok');
  como('master');
  h.escopo.mockResolvedValue({ total: true });
  h.listar.mockResolvedValue([conta('act_11111'), conta('act_22222'), conta('act_33333')]);
  h.vinculos.mockResolvedValue([
    { ad_account_id: 'act_11111', cliente_id: A, nome: null },
    { ad_account_id: 'act_22222', cliente_id: B, nome: null },
  ]);
  h.cliente.mockReturnValue({ id: A });
});

describe('GET /api/meta-ads/accounts', () => {
  it('master vê todas; com clienteId vê as do cliente e as livres para vincular', async () => {
    expect((await (await GET(new Request('http://x'))).json()).accounts).toHaveLength(3);
    const r = await (await GET(new Request(`http://x?clienteId=${A}`))).json();
    expect(r.accounts.map((c: { id: string }) => c.id)).toEqual(['act_11111']);
    expect(r.disponiveis.map((c: { id: string }) => c.id)).toEqual(['act_33333']);
    expect(r.podeVincular).toBe(true);
  });

  it('sócio só vê contas de clientes liberados, e nunca as livres nem pode vincular', async () => {
    como('membro', true);
    h.escopo.mockResolvedValue({ total: false, ids: [A] });
    const r = await (await GET(new Request('http://x'))).json();
    expect(r.accounts.map((c: { id: string }) => c.id)).toEqual(['act_11111']);
    expect(r.podeVincular).toBe(false);
    expect((await GET(new Request(`http://x?clienteId=${B}`))).status).toBe(404);
  });

  it('colaborador: 403; sem token de anúncios: lista vazia com aviso (não cai em token de Instagram)', async () => {
    como('membro', false);
    expect((await GET(new Request('http://x'))).status).toBe(403);
    como('master');
    vi.stubEnv('META_ADS_ACCESS_TOKEN', '');
    const r = await (await GET(new Request('http://x'))).json();
    expect(r.accounts).toEqual([]);
    expect(h.listar).not.toHaveBeenCalled();
  });
});

describe('POST /api/meta-ads/accounts (vincular)', () => {
  const post = (corpo: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(corpo) }));

  it('só o master vincula', async () => {
    como('membro', true);
    expect((await post({ adAccountId: 'act_33333', clienteId: A })).status).toBe(403);
    expect(h.upserts).toHaveLength(0);
  });
  it('master vincula a cliente da agência, desvincula com null e recusa dados ruins', async () => {
    expect((await post({ adAccountId: 'act_33333', clienteId: A })).status).toBe(200);
    expect(h.upserts[0]).toMatchObject({ agencia_id: 'ag1', cliente_id: A, ad_account_id: 'act_33333' });
    expect((await post({ adAccountId: '33333', clienteId: null })).status).toBe(200);
    expect(h.deletes).toHaveLength(1);
    expect((await post({ adAccountId: 'abc', clienteId: A })).status).toBe(400);
    expect((await post({ adAccountId: 'act_33333', clienteId: 'x' })).status).toBe(400);
    h.cliente.mockReturnValue(null);
    expect((await post({ adAccountId: 'act_33333', clienteId: A })).status).toBe(404);
  });
});
