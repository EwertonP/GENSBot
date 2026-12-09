import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@/lib/clientes-server', () => ({
  respostaErro: (erro: string, status: number) => Response.json({ error: erro }, { status }),
  escopoClientes: async (ctx: { escopoIds?: string[]; membro: { papel: string } }) => (ctx.membro.papel === 'master' ? { total: true } : { total: false, ids: ctx.escopoIds ?? [] }),
  podeAcessarCliente: (e: { total: boolean; ids?: string[] }, id: string | null) => e.total || (!!id && !!e.ids?.includes(id)),
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));

import { exigirMasterOuSocio, normalizarContaAnuncio, tokenMetaAds, verificarConta } from './acesso';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const ctx = (papel: string, extra: Record<string, unknown> = {}, escopoIds: string[] = []) =>
  ({ membro: { papel, agencia_id: 'ag1', ...extra }, escopoIds }) as never;

let vinculo: { cliente_id: string } | null = null;
let falha = false;
const consultas: Array<Record<string, unknown>> = [];
const db = {
  from: () => {
    const f: Record<string, unknown> = {};
    const c: Record<string, unknown> = {
      select: () => c,
      eq: (col: string, v: unknown) => ((f[col] = v), c),
      maybeSingle: async () => (consultas.push({ ...f }), falha ? { data: null, error: { message: 'boom' } } : { data: vinculo, error: null }),
    };
    return c;
  },
} as unknown as SupabaseClient;

beforeEach(() => {
  vinculo = null;
  falha = false;
  consultas.length = 0;
});

describe('normalizarContaAnuncio', () => {
  it('aceita act_123… e 123…, recusa o resto (nada de montar caminho com texto livre)', () => {
    expect(normalizarContaAnuncio('act_1234567')).toBe('act_1234567');
    expect(normalizarContaAnuncio(' 1234567 ')).toBe('act_1234567');
    for (const ruim of ['act_', '12', 'act_12/../me', '123?x=1', null, undefined, 5]) expect(normalizarContaAnuncio(ruim)).toBeNull();
  });
});

describe('tokenMetaAds', () => {
  it('vem só da variável de anúncios, nunca do Instagram', () => {
    vi.stubEnv('META_ADS_ACCESS_TOKEN', '  tok  ');
    expect(tokenMetaAds()).toBe('tok');
    vi.stubEnv('META_ADS_ACCESS_TOKEN', '');
    expect(tokenMetaAds()).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe('exigirMasterOuSocio', () => {
  it('master e sócio entram; colaborador e portal do cliente não', async () => {
    expect(exigirMasterOuSocio(ctx('master'))).toBeNull();
    expect(exigirMasterOuSocio(ctx('membro', { socio: true }))).toBeNull();
    expect((await exigirMasterOuSocio(ctx('membro', { socio: false }))!.json()).error).toContain('master e aos sócios');
    expect(exigirMasterOuSocio(ctx('cliente'))!.status).toBe(403);
  });
});

describe('verificarConta', () => {
  it('master alcança qualquer conta, sem consultar o banco', async () => {
    expect(await verificarConta(ctx('master'), 'act_1', db)).toBeNull();
    expect(consultas).toHaveLength(0);
  });
  it('sócio: conta de cliente liberado passa; de outro cliente ou sem vínculo é 404', async () => {
    vinculo = { cliente_id: A };
    expect(await verificarConta(ctx('membro', { socio: true }, [A]), 'act_1', db)).toBeNull();
    expect(consultas[0]).toMatchObject({ agencia_id: 'ag1', ad_account_id: 'act_1' });

    vinculo = { cliente_id: B };
    expect((await verificarConta(ctx('membro', { socio: true }, [A]), 'act_1', db))!.status).toBe(404);

    vinculo = null;
    expect((await verificarConta(ctx('membro', { socio: true }, [A]), 'act_1', db))!.status).toBe(404);
  });
  it('colaborador e portal do cliente: 403 antes de consultar', async () => {
    expect((await verificarConta(ctx('membro', { socio: false }, [A]), 'act_1', db))!.status).toBe(403);
    expect((await verificarConta(ctx('cliente'), 'act_1', db))!.status).toBe(403);
    expect(consultas).toHaveLength(0);
  });
  it('erro de banco: falha fechada (500), nunca libera', async () => {
    falha = true;
    expect((await verificarConta(ctx('membro', { socio: true }, [A]), 'act_1', db))!.status).toBe(500);
  });
});
