import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockInsert = vi.fn().mockResolvedValue({ error: null });
const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
const mockMaybeSingle = vi.fn();

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn((table: string) => {
      if (table === 'cliente_sites') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: mockMaybeSingle,
            }),
          }),
          update: () => ({
            eq: mockUpdateEq,
          }),
        };
      }
      if (table === 'cliente_site_eventos') {
        return {
          insert: mockInsert,
        };
      }
      return {};
    }),
  },
}));

import { POST } from './route';

describe('POST /api/sites/collect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: 'site-123',
        url_site: 'https://liaarruda.com.br',
        dominios_permitidos: ['liaarruda.com.br'],
        ativo: true,
        secoes_detectadas: [],
      },
      error: null,
    });
  });

  it('ignora robôs e buscadores sem consultar ou sujar o banco', async () => {
    const req = new Request('http://localhost:3000/api/sites/collect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      },
      body: JSON.stringify({
        siteKey: 'gs_pub_abc123',
        events: [{ tipo: 'pageview', path: '/' }],
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, ignored: 'bot' });
    expect(mockMaybeSingle).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('bloqueia envio quando Origin pertence a domínio não autorizado (403)', async () => {
    const req = new Request('http://localhost:3000/api/sites/collect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Origin: 'https://site-invasor.com',
      },
      body: JSON.stringify({
        siteKey: 'gs_pub_abc123',
        events: [{ tipo: 'pageview', path: '/' }],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('grava lote válido de eventos humanos e atualiza seções detectadas', async () => {
    const req = new Request('http://localhost:3000/api/sites/collect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1',
        Origin: 'https://www.liaarruda.com.br',
      },
      body: JSON.stringify({
        siteKey: 'gs_pub_abc123',
        screenWidth: 390,
        events: [
          { tipo: 'pageview', path: '/' },
          { tipo: 'whatsapp_click', label: 'Botão do topo', xPct: 48.2, yPct: 14.5 },
          { tipo: 'section_view', secaoId: 'planos' },
        ],
        secoesDetectadas: [
          { id: 'topo', rotulo: 'Topo', ordem: 0 },
          { id: 'planos', rotulo: 'Planos', ordem: 1 },
        ],
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, saved: 3 });
    expect(mockInsert).toHaveBeenCalledTimes(1);
    const insertedRows = mockInsert.mock.calls[0][0];
    expect(insertedRows).toHaveLength(3);
    expect(insertedRows[0].device).toBe('mobile');
    expect(insertedRows[1].elemento_label).toBe('Botão do topo');
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'site-123');
  });
});
