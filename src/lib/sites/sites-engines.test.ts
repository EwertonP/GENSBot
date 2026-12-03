import { describe, expect, it } from 'vitest';
import { detectarDispositivo, ehRoboOuBuscador, gerarSessionHashAnonimo } from './bot-filter';
import { avaliarSEOPost } from './seo-scorer';
import { gerarInsightsHeatmap } from './heatmap-insights';
import { agregarEventosDoSite } from './analytics-aggregator';
import { dominioPermitido, gerarSlugPost } from './types';

describe('bot-filter', () => {
  it('bloqueia buscadores, crawlers de link e ferramentas headless', () => {
    expect(ehRoboOuBuscador('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(ehRoboOuBuscador('WhatsApp/2.23.20.0')).toBe(true);
    expect(ehRoboOuBuscador('Mozilla/5.0 HeadlessChrome/120.0')).toBe(true);
    expect(ehRoboOuBuscador('')).toBe(true);
  });

  it('aceita navegadores reais desktop e mobile', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
    expect(ehRoboOuBuscador(iphone)).toBe(false);
    expect(ehRoboOuBuscador(mac)).toBe(false);
    expect(detectarDispositivo(iphone)).toBe('mobile');
    expect(detectarDispositivo(mac)).toBe('desktop');
  });

  it('gera hash determinístico no mesmo dia e muda no dia seguinte', () => {
    const h1 = gerarSessionHashAnonimo({
      siteId: 's1',
      ip: '1.2.3.4',
      userAgent: 'Safari',
      agora: new Date('2026-12-03T12:00:00Z'),
    });
    const h2 = gerarSessionHashAnonimo({
      siteId: 's1',
      ip: '1.2.3.4',
      userAgent: 'Safari',
      agora: new Date('2026-12-04T12:00:00Z'),
    });
    expect(h1).toHaveLength(20);
    expect(h1).not.toBe(h2);
  });
});

describe('seo-scorer', () => {
  it('dá nota baixa e próximo passo claro para rascunho cru', () => {
    const res = avaliarSEOPost({
      titulo: 'Fotos de ensaio',
      resumo: '',
      conteudoMarkdown: 'Texto bem curtinho.',
    });
    expect(res.score).toBeLessThan(35);
    expect(res.nivel).toBe('critico');
    expect(res.proximoPasso.length).toBeGreaterThan(10);
  });

  it('dá nota excelente (>= 85) para post otimizado completo', () => {
    const paragrafo = Array(70)
      .fill('Um ensaio de marca pessoal em São Paulo ajuda profissionais liberais a transmitirem autoridade imediata.')
      .join(' ');
    const res = avaliarSEOPost({
      titulo: 'Ensaio de marca pessoal em São Paulo: como planejar suas fotos',
      resumo:
        'Descubra como funciona um ensaio de marca pessoal em São Paulo, o que vestir e quantas fotos você recebe para posicionar seu trabalho.',
      palavraChaveFoco: 'ensaio de marca pessoal em São Paulo',
      imagemCapaUrl: 'https://exemplo.com/capa.jpg',
      imagemCapaAlt: 'Fotógrafa dirigindo ensaio de marca pessoal em estúdio',
      conteudoMarkdown: `## Como funciona o planejamento\n\n${paragrafo}\n\n## Próximo passo\n\nChame no WhatsApp e agende sua sessão.`,
    });
    expect(res.score).toBeGreaterThanOrEqual(85);
    expect(res.nivel).toBe('excelente');
  });
});

describe('heatmap-insights & analytics-aggregator', () => {
  it('gera insights em português simples sobre queda de rolagem, botão WhatsApp e cliques de frustração', () => {
    const insights = gerarInsightsHeatmap({
      totalVisitas: 100,
      totalCliquesWhatsapp: 12,
      totalRageClicks: 4,
      secaoComMaisRageClicks: 'Galeria de Fotos',
      secoes: [
        { id: 'topo', rotulo: 'Topo', ordem: 0, visitantes: 100, percentual: 100 },
        { id: 'planos', rotulo: 'Planos', ordem: 1, visitantes: 82, percentual: 82 },
        { id: 'depoimentos', rotulo: 'Depoimentos', ordem: 2, visitantes: 38, percentual: 38 },
      ],
      botoesWhatsapp: [
        { label: 'Botão do topo', cliques: 9, percentual: 75 },
        { label: 'Rodapé', cliques: 3, percentual: 25 },
      ],
    });

    expect(insights.some((i) => i.id === 'queda_rolagem' && i.titulo.includes('Depoimentos'))).toBe(true);
    expect(insights.some((i) => i.id === 'secao_estrategica_forte' && i.titulo.includes('Planos'))).toBe(true);
    expect(insights.some((i) => i.id === 'botao_campeao_whatsapp' && i.titulo.includes('75%'))).toBe(true);
    expect(insights.some((i) => i.id === 'cliques_frustracao' && i.titulo.includes('Galeria de Fotos'))).toBe(true);
  });

  it('agrega visitas únicas, páginas vistas e cliques de WhatsApp corretamente', () => {
    const resumo = agregarEventosDoSite(
      [
        { session_hash: 'u1', tipo: 'pageview', path: '/', device: 'desktop', x_pct: null, y_pct: null, secao_id: null, elemento_label: null, criado_em: '2026-12-03T10:00:00Z' },
        { session_hash: 'u1', tipo: 'pageview', path: '/sobre', device: 'desktop', x_pct: null, y_pct: null, secao_id: null, elemento_label: null, criado_em: '2026-12-03T10:01:00Z' },
        { session_hash: 'u2', tipo: 'pageview', path: '/', device: 'mobile', x_pct: null, y_pct: null, secao_id: null, elemento_label: null, criado_em: '2026-12-03T10:02:00Z' },
        { session_hash: 'u2', tipo: 'whatsapp_click', path: '/', device: 'mobile', x_pct: 50, y_pct: 20, secao_id: 'topo', elemento_label: 'Quero agendar', criado_em: '2026-12-03T10:03:00Z' },
      ],
      [
        { id: 'topo', rotulo: 'Topo', ordem: 0 },
        { id: 'planos', rotulo: 'Planos', ordem: 1 },
      ]
    );

    expect(resumo.visitas).toBe(2);
    expect(resumo.paginasVistas).toBe(3);
    expect(resumo.cliquesWhatsapp).toBe(1);
    expect(resumo.taxaConversaoWhatsapp).toBe(50);
    expect(resumo.botoesWhatsapp[0]).toEqual({ label: 'Quero agendar', cliques: 1, percentual: 100 });
  });

  it('valida domínios permitidos e slugs', () => {
    expect(gerarSlugPost('Quantas fotos você recebe num ensaio?')).toBe('quantas-fotos-voce-recebe-num-ensaio');
    expect(dominioPermitido('https://www.liaarruda.com.br', 'https://liaarruda.com.br')).toBe(true);
    expect(dominioPermitido('https://preview.liaarruda.com.br', 'https://liaarruda.com.br')).toBe(true);
    expect(dominioPermitido('https://invasor.com', 'https://liaarruda.com.br')).toBe(false);
  });
});
