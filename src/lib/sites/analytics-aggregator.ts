import { gerarInsightsHeatmap, type InsightComportamento } from './heatmap-insights';
import type {
  BotaoWhatsappRanking,
  DispositivoSite,
  PontoCalor,
  SecaoRetencaoItem,
  SiteSecaoDetectada,
  TipoEventoSite,
} from './types';

export interface EventoBrutoSite {
  session_hash: string;
  tipo: TipoEventoSite;
  path: string;
  device: DispositivoSite;
  x_pct: number | null;
  y_pct: number | null;
  secao_id: string | null;
  elemento_label: string | null;
  criado_em: string;
}

export interface ResumoAnalyticsSite {
  visitas: number;
  paginasVistas: number;
  cliquesWhatsapp: number;
  taxaConversaoWhatsapp: number;
  botoesWhatsapp: BotaoWhatsappRanking[];
  heatmap: {
    desktop: {
      totalCliques: number;
      rageClicks: number;
      pontos: PontoCalor[];
      secoes: SecaoRetencaoItem[];
      insights: InsightComportamento[];
    };
    mobile: {
      totalCliques: number;
      rageClicks: number;
      pontos: PontoCalor[];
      secoes: SecaoRetencaoItem[];
      insights: InsightComportamento[];
    };
  };
}

function agruparPontosCalor(eventosClique: EventoBrutoSite[]): PontoCalor[] {
  const grade = new Map<string, PontoCalor>();
  for (const ev of eventosClique) {
    if (ev.x_pct == null || ev.y_pct == null) continue;
    const x = Math.min(100, Math.max(0, Math.round(ev.x_pct * 2) / 2));
    const y = Math.min(100, Math.max(0, Math.round(ev.y_pct * 2) / 2));
    const chave = `${Math.round(x)}:${Math.round(y)}:${ev.tipo === 'rage_click' ? 'r' : 'c'}`;
    const atual = grade.get(chave);
    if (atual) {
      atual.peso += 1;
    } else {
      grade.set(chave, {
        x,
        y,
        peso: 1,
        rage: ev.tipo === 'rage_click',
        label: ev.elemento_label,
      });
    }
  }
  return [...grade.values()].sort((a, b) => b.peso - a.peso).slice(0, 250);
}

function montarRetencaoPorDispositivo(
  eventos: EventoBrutoSite[],
  device: DispositivoSite,
  secoesCatalogo: SiteSecaoDetectada[]
): {
  totalCliques: number;
  rageClicks: number;
  pontos: PontoCalor[];
  secoes: SecaoRetencaoItem[];
  insights: InsightComportamento[];
} {
  const doDevice = eventos.filter((e) => e.device === device);
  const sessoesVisitantes = new Set(
    doDevice.filter((e) => e.tipo === 'pageview' || e.tipo === 'section_view').map((e) => e.session_hash)
  );
  const baseVisitantes = sessoesVisitantes.size;

  const cliquesNormais = doDevice.filter((e) => e.tipo === 'click' || e.tipo === 'whatsapp_click');
  const cliquesRage = doDevice.filter((e) => e.tipo === 'rage_click');
  const pontos = agruparPontosCalor([...cliquesNormais, ...cliquesRage]);

  // Mapeia quantas sessões únicas viram cada seção
  const sessoesPorSecao = new Map<string, Set<string>>();
  const rotuloPorSecao = new Map<string, string>();
  for (const s of secoesCatalogo) {
    rotuloPorSecao.set(s.id, s.rotulo);
  }

  for (const ev of doDevice) {
    if (ev.tipo !== 'section_view' || !ev.secao_id) continue;
    if (!sessoesPorSecao.has(ev.secao_id)) {
      sessoesPorSecao.set(ev.secao_id, new Set());
    }
    sessoesPorSecao.get(ev.secao_id)!.add(ev.session_hash);
    if (ev.elemento_label && !rotuloPorSecao.has(ev.secao_id)) {
      rotuloPorSecao.set(ev.secao_id, ev.elemento_label);
    }
  }

  const idsOrdenados: { id: string; rotulo: string; ordem: number }[] =
    secoesCatalogo.length > 0
      ? [...secoesCatalogo].sort((a, b) => a.ordem - b.ordem)
      : [...sessoesPorSecao.keys()].map((id, idx) => ({
          id,
          rotulo: rotuloPorSecao.get(id) || id,
          ordem: idx,
        }));

  const secoes: SecaoRetencaoItem[] = idsOrdenados.map((sec, idx) => {
    const vistos = sessoesPorSecao.get(sec.id)?.size ?? (idx === 0 ? baseVisitantes : 0);
    const denom = Math.max(baseVisitantes, vistos, 1);
    const pct = baseVisitantes === 0 && vistos === 0 ? 0 : Math.min(100, Math.round((vistos / denom) * 100));
    return {
      id: sec.id,
      rotulo: sec.rotulo,
      ordem: sec.ordem,
      visitantes: vistos,
      percentual: idx === 0 && baseVisitantes > 0 ? 100 : pct,
    };
  });

  // Ranking WhatsApp neste device
  const whatsDevice = doDevice.filter((e) => e.tipo === 'whatsapp_click');
  const mapaBotoes = new Map<string, number>();
  for (const w of whatsDevice) {
    const lbl = (w.elemento_label || 'Botão de WhatsApp').trim();
    mapaBotoes.set(lbl, (mapaBotoes.get(lbl) || 0) + 1);
  }
  const botoesWhatsapp: BotaoWhatsappRanking[] = [...mapaBotoes.entries()]
    .map(([label, cliques]) => ({
      label,
      cliques,
      percentual: whatsDevice.length > 0 ? Math.round((cliques / whatsDevice.length) * 100) : 0,
    }))
    .sort((a, b) => b.cliques - a.cliques);

  // Seção onde mais ocorreram cliques de frustração
  const ragePorSecao = new Map<string, number>();
  for (const r of cliquesRage) {
    const chave = r.secao_id ? rotuloPorSecao.get(r.secao_id) || r.secao_id : r.elemento_label || '';
    if (chave) ragePorSecao.set(chave, (ragePorSecao.get(chave) || 0) + 1);
  }
  const secaoComMaisRageClicks =
    [...ragePorSecao.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  const insights = gerarInsightsHeatmap({
    secoes,
    botoesWhatsapp,
    totalVisitas: baseVisitantes,
    totalCliquesWhatsapp: whatsDevice.length,
    totalRageClicks: cliquesRage.length,
    secaoComMaisRageClicks,
  });

  return {
    totalCliques: cliquesNormais.length,
    rageClicks: cliquesRage.length,
    pontos,
    secoes,
    insights,
  };
}

export function agregarEventosDoSite(
  eventos: EventoBrutoSite[],
  secoesCatalogo: SiteSecaoDetectada[] = []
): ResumoAnalyticsSite {
  const pageviews = eventos.filter((e) => e.tipo === 'pageview');
  const sessoesUnicas = new Set(
    eventos.filter((e) => e.tipo === 'pageview' || e.tipo === 'section_view').map((e) => e.session_hash)
  );
  const visitas = sessoesUnicas.size;
  const paginasVistas = pageviews.length;

  const whatsEvents = eventos.filter((e) => e.tipo === 'whatsapp_click');
  const cliquesWhatsapp = whatsEvents.length;
  const taxaConversaoWhatsapp =
    visitas > 0 ? Math.round((cliquesWhatsapp / visitas) * 1000) / 10 : 0;

  const mapaWhatsGlobal = new Map<string, number>();
  for (const w of whatsEvents) {
    const lbl = (w.elemento_label || 'Botão de WhatsApp').trim();
    mapaWhatsGlobal.set(lbl, (mapaWhatsGlobal.get(lbl) || 0) + 1);
  }
  const botoesWhatsapp: BotaoWhatsappRanking[] = [...mapaWhatsGlobal.entries()]
    .map(([label, cliques]) => ({
      label,
      cliques,
      percentual: cliquesWhatsapp > 0 ? Math.round((cliques / cliquesWhatsapp) * 100) : 0,
    }))
    .sort((a, b) => b.cliques - a.cliques);

  return {
    visitas,
    paginasVistas,
    cliquesWhatsapp,
    taxaConversaoWhatsapp,
    botoesWhatsapp,
    heatmap: {
      desktop: montarRetencaoPorDispositivo(eventos, 'desktop', secoesCatalogo),
      mobile: montarRetencaoPorDispositivo(eventos, 'mobile', secoesCatalogo),
    },
  };
}
