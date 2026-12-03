import type { BotaoWhatsappRanking, SecaoRetencaoItem } from './types';

export interface InsightComportamento {
  id: string;
  tom: 'alerta' | 'positivo' | 'dica';
  titulo: string;
  detalhe: string;
}

export interface EntradaInsightsHeatmap {
  secoes: SecaoRetencaoItem[];
  botoesWhatsapp: BotaoWhatsappRanking[];
  totalVisitas: number;
  totalCliquesWhatsapp: number;
  totalRageClicks: number;
  secaoComMaisRageClicks?: string | null;
}

const SECOES_ESTRATEGICAS_REGEX = /plano|preco|preço|investimento|pacote|oferta|valor|agenda|contato|portfolio|portfólio/i;

/**
 * Gera frases diretas e acionáveis em português simples para o bloco
 * "O que os dados dizem" na tela de Mapa de Calor.
 */
export function gerarInsightsHeatmap(dados: EntradaInsightsHeatmap): InsightComportamento[] {
  const insights: InsightComportamento[] = [];

  if (dados.totalVisitas <= 0 && dados.secoes.length === 0 && dados.totalCliquesWhatsapp === 0) {
    return [
      {
        id: 'aguardando_dados',
        tom: 'dica',
        titulo: 'Ainda coletando as primeiras visitas desta página.',
        detalhe: 'Assim que as pessoas navegarem e rolarem pelo site, você verá aqui até onde elas chegam e quais botões mais funcionam.',
      },
    ];
  }

  // 1. Queda de rolagem antes de seção importante (< 50%)
  const ordenadas = [...dados.secoes].sort((a, b) => a.ordem - b.ordem);
  const primeiraQuedaForte = ordenadas.find((s, idx) => idx > 0 && s.percentual <= 50);

  if (primeiraQuedaForte) {
    insights.push({
      id: 'queda_rolagem',
      tom: 'alerta',
      titulo: `Metade das pessoas vai embora antes de "${primeiraQuedaForte.rotulo}" (${primeiraQuedaForte.percentual}% chegam lá).`,
      detalhe:
        'Se algo importante (preço, botão de agendamento ou depoimentos) estiver depois disso, a maioria não vê. Vale subir essa seção ou encurtar os blocos de cima.',
    });
  }

  // 2. Seção estratégica (Planos / Preços / Portfólio) com boa retenção (>= 65%)
  const estrategicaForte = ordenadas.find(
    (s) => SECOES_ESTRATEGICAS_REGEX.test(s.rotulo) && s.percentual >= 65
  );
  if (estrategicaForte) {
    insights.push({
      id: 'secao_estrategica_forte',
      tom: 'positivo',
      titulo: `${estrategicaForte.percentual}% das pessoas chegam até "${estrategicaForte.rotulo}".`,
      detalhe: 'Boa parte dos visitantes vê essa parte estratégica da página antes de decidir chamar.',
    });
  } else if (!primeiraQuedaForte && ordenadas.length >= 3) {
    const ultima = ordenadas[ordenadas.length - 1];
    if (ultima.percentual >= 60) {
      insights.push({
        id: 'leitura_completa',
        tom: 'positivo',
        titulo: `${ultima.percentual}% das pessoas leem a página quase até o fim ("${ultima.rotulo}").`,
        detalhe: 'O ritmo da página está segurando bem a atenção de quem entra.',
      });
    }
  }

  // 3. Botão campeão do WhatsApp
  if (dados.botoesWhatsapp.length > 0 && dados.totalCliquesWhatsapp > 0) {
    const campeao = [...dados.botoesWhatsapp].sort((a, b) => b.cliques - a.cliques)[0];
    if (campeao && campeao.cliques > 0) {
      insights.push({
        id: 'botao_campeao_whatsapp',
        tom: 'positivo',
        titulo: `${campeao.percentual}% dos cliques no WhatsApp saem de "${campeao.label}".`,
        detalhe: 'É o botão que mais converte hoje. Mantenha o texto claro e a posição dele visível quando mexer na página.',
      });
    }
  } else if (dados.totalVisitas >= 20 && dados.totalCliquesWhatsapp === 0) {
    insights.push({
      id: 'sem_cliques_whatsapp',
      tom: 'alerta',
      titulo: `${dados.totalVisitas} visitas e nenhum clique no WhatsApp ainda.`,
      detalhe: 'Experimente deixar o botão do topo mais direto (ex.: "Agendar pelo WhatsApp") e conferir se o número está correto na aba Site.',
    });
  }

  // 4. Cliques de frustração (Rage Clicks)
  if (dados.totalRageClicks >= 2) {
    const onde = dados.secaoComMaisRageClicks
      ? ` na parte "${dados.secaoComMaisRageClicks}"`
      : ' em um ponto da página';
    insights.push({
      id: 'cliques_frustracao',
      tom: 'alerta',
      titulo: `${dados.totalRageClicks} cliques de frustração detectados${onde}.`,
      detalhe: 'As pessoas estão clicando várias vezes seguidas achando que uma foto ou caixa é clicável. Vale transformar esse item em link ou botão.',
    });
  }

  return insights.slice(0, 4);
}
