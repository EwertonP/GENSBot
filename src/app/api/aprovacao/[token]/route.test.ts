import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, notificarMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  notificarMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: fromMock,
  },
}));

vi.mock('@/lib/notificar', () => ({
  notificar: notificarMock,
}));

import { POST } from './route';

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/aprovacao/tok-123', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/aprovacao/[token] — editar_legenda', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('atualiza a legenda mantendo o status em revisao_cliente e notifica a equipe', async () => {
    let payloadAtualizado: Record<string, unknown> | null = null;

    fromMock.mockImplementation(() => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'item-1',
              status: 'revisao_cliente',
              legenda: 'Legenda antiga',
              comentarios_revisao: [],
              historico_atividades: [],
            },
            error: null,
          }),
        }),
      }),
      update: vi.fn().mockImplementation((payload: Record<string, unknown>) => {
        payloadAtualizado = payload;
        return {
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'item-1',
                  titulo: 'Reels de teste',
                  status: 'revisao_cliente',
                  legenda: payload.legenda,
                  historico_atividades: payload.historico_atividades,
                  responsavel_id: 'user-1',
                  co_responsaveis_ids: [],
                  notion_page_id: null,
                },
                error: null,
              }),
            }),
          }),
        };
      }),
    }));

    const res = await POST(
      makeRequest({
        acao: 'editar_legenda',
        legenda: '  Nova legenda ajustada pelo cliente\r\nCom segunda linha  ',
        autor: 'Camila',
      }),
      { params: Promise.resolve({ token: 'tok-123' }) }
    );

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(payloadAtualizado).not.toBeNull();
    expect(payloadAtualizado!.status).toBe('revisao_cliente');
    expect(payloadAtualizado!.legenda).toBe('Nova legenda ajustada pelo cliente\nCom segunda linha');
    expect(Array.isArray(payloadAtualizado!.historico_atividades)).toBe(true);
    expect((payloadAtualizado!.historico_atividades as Array<{ autor_nome: string }>)[0].autor_nome).toBe('Camila');
    expect(notificarMock).toHaveBeenCalledTimes(1);
    expect(notificarMock).toHaveBeenCalledWith(
      ['user-1'],
      expect.objectContaining({
        tipo: 'cliente_sugeriu_texto',
        titulo: 'Cliente editou a legenda',
      })
    );
  });

  it('rejeita legenda acima do limite de 2200 caracteres', async () => {
    fromMock.mockImplementation(() => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'item-1',
              status: 'revisao_cliente',
              legenda: 'Antiga',
              comentarios_revisao: [],
              historico_atividades: [],
            },
            error: null,
          }),
        }),
      }),
    }));

    const res = await POST(
      makeRequest({
        acao: 'editar_legenda',
        legenda: 'a'.repeat(2201),
        autor: 'Camila',
      }),
      { params: Promise.resolve({ token: 'tok-123' }) }
    );

    expect(res.status).toBe(400);
    expect(notificarMock).not.toHaveBeenCalled();
  });

  it('bloqueia edição quando o post já foi aprovado/agendado', async () => {
    fromMock.mockImplementation(() => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'item-1',
              status: 'agendamento',
              legenda: 'Antiga',
              comentarios_revisao: [],
              historico_atividades: [],
            },
            error: null,
          }),
        }),
      }),
    }));

    const res = await POST(
      makeRequest({
        acao: 'editar_legenda',
        legenda: 'Tentativa tardia',
        autor: 'Camila',
      }),
      { params: Promise.resolve({ token: 'tok-123' }) }
    );

    expect(res.status).toBe(409);
    expect(notificarMock).not.toHaveBeenCalled();
  });
});
