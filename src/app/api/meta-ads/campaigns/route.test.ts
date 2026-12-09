import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  contexto: vi.fn(),
  vinculo: vi.fn(),
  escopo: vi.fn(),
  conta: vi.fn(),
  status: vi.fn(),
  orcamento: vi.fn(),
  listar: vi.fn(),
}));

vi.mock('@/lib/clientes-server', () => ({
  getContextoAgencia: h.contexto,
  respostaErro: (erro: string, status: number) => Response.json({ error: erro }, { status }),
  escopoClientes: h.escopo,
  podeAcessarCliente: (e: { total: boolean; ids?: string[] }, id: string | null) => e.total || (!!id && !!e.ids?.includes(id)),
}));
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: h.vinculo(), error: null }) }) }) }) }) } }));
vi.mock('@/lib/meta-ads/client', () => ({ obterContaDaCampanha: h.conta, alterarStatusCampanha: h.status, alterarOrcamentoCampanha: h.orcamento, listarCampanhas: h.listar }));

import { GET, PATCH } from './route';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const como = (papel: string, socio = false) => h.contexto.mockResolvedValue({ ok: true, ctx: { membro: { papel, socio, agencia_id: 'ag1' } } });
const patch = (corpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(corpo) }));
const get = (conta: string) => GET(new Request(`http://x?adAccountId=${encodeURIComponent(conta)}`));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('META_ADS_ACCESS_TOKEN', 'tok-ads');
  como('membro', true);
  h.escopo.mockResolvedValue({ total: false, ids: [A] });
  h.vinculo.mockReturnValue({ cliente_id: A });
  h.conta.mockResolvedValue('act_100000');
  h.status.mockResolvedValue(true);
  h.listar.mockResolvedValue([{ id: '1' }]);
});

describe('PATCH /api/meta-ads/campaigns', () => {
  it('sócio altera campanha de conta de cliente liberado, com o token de anúncios', async () => {
    const r = await patch({ campaignId: '120000000001', status: 'PAUSED' });
    expect(r.status).toBe(200);
    expect(h.status).toHaveBeenCalledWith('120000000001', 'PAUSED', 'tok-ads');
  });

  it('campanha de conta de OUTRO cliente: 404 e nada é alterado', async () => {
    h.vinculo.mockReturnValue({ cliente_id: B });
    expect((await patch({ campaignId: '120000000001', status: 'PAUSED', dailyBudget: 500 })).status).toBe(404);
    expect(h.status).not.toHaveBeenCalled();
    expect(h.orcamento).not.toHaveBeenCalled();
  });

  it('conta sem vínculo: 404 para o sócio, mas o master alcança', async () => {
    h.vinculo.mockReturnValue(null);
    expect((await patch({ campaignId: '120000000001', status: 'ACTIVE' })).status).toBe(404);
    como('master');
    expect((await patch({ campaignId: '120000000001', status: 'ACTIVE' })).status).toBe(200);
  });

  it('colaborador: 403 antes de falar com a Meta', async () => {
    como('membro', false);
    expect((await patch({ campaignId: '120000000001', status: 'PAUSED' })).status).toBe(403);
    expect(h.conta).not.toHaveBeenCalled();
  });

  it('id de campanha inválido (caminho forjado) e token ausente', async () => {
    expect((await patch({ campaignId: '123/../me', status: 'PAUSED' })).status).toBe(400);
    vi.stubEnv('META_ADS_ACCESS_TOKEN', '');
    expect((await patch({ campaignId: '120000000001', status: 'PAUSED' })).status).toBe(503);
    expect(h.conta).not.toHaveBeenCalled();
  });
});

describe('GET /api/meta-ads/campaigns', () => {
  it('só lista campanhas de conta liberada; outra conta é 404; conta inválida é 400', async () => {
    expect((await get('act_100000')).status).toBe(200);
    h.vinculo.mockReturnValue({ cliente_id: B });
    expect((await get('act_100000')).status).toBe(404);
    expect((await get('x/../y')).status).toBe(400);
    expect(h.listar).toHaveBeenCalledTimes(1);
  });
});
