import {
  Sun,
  BarChart3,
  CheckSquare,
  Briefcase,
  Layers,
  CalendarDays,
  Send,
  TrendingUp,
  Workflow,
  Users,
  MessageCircle,
  Link2,
  Users2,
  FileQuestion,
  Target,
  Wallet,
  FileSignature,
  Globe,
} from 'lucide-react';

/**
 * Fonte única das telas do app: rótulo do menu, título/subtítulo do
 * cabeçalho, ícone e grupo. Menu lateral, cabeçalho, barra do celular e a
 * busca rápida (Ctrl+K) leem daqui — antes eram 3 listas que discordavam
 * ("Contatos & Leads" no menu, "Leads & Público" no título).
 */

export const TELAS = {
  meu_dia: {
    label: 'Meu Dia',
    titulo: 'Meu Dia de Trabalho',
    subtitulo: 'Tarefas de hoje, demandas sob sua responsabilidade, agenda dos próximos 7 dias e aprovações.',
    icon: Sun,
    grupo: 'operacao',
  },
  dashboard: {
    label: 'Dashboard',
    titulo: 'Dashboard',
    subtitulo: 'Visão unificada das métricas, da fila e das automações.',
    icon: BarChart3,
    grupo: 'operacao',
  },
  esteira: {
    label: 'Demandas & Esteira',
    titulo: 'Demandas & Aprovação',
    subtitulo: 'Produção de posts e reels, com aprovação do cliente pelo WhatsApp.',
    icon: Layers,
    grupo: 'operacao',
  },
  calendario_geral: {
    label: 'Calendário',
    titulo: 'Calendário de postagens',
    subtitulo: 'Todos os posts de todos os clientes, com conflitos de horário em destaque.',
    icon: CalendarDays,
    grupo: 'operacao',
  },
  rotina: {
    label: 'Rotina & Tarefas',
    titulo: 'Rotina da agência',
    subtitulo: 'Tarefas internas e pendências do dia a dia.',
    icon: CheckSquare,
    grupo: 'operacao',
  },
  sites: {
    label: 'Sites & Painéis',
    titulo: 'Sites & Painéis dos Clientes',
    subtitulo: 'Analytics sem cookies, mapa de calor, editor ao vivo e blog com SEO para cada site entregue.',
    icon: Globe,
    grupo: 'operacao',
  },
  crm: {
    label: 'CRM de Vendas',
    titulo: 'CRM de Vendas',
    subtitulo: 'Funis de negociação, gestão de oportunidades e acompanhamento de leads.',
    icon: Target,
    grupo: 'comercial',
  },
  documentos: {
    label: 'Propostas & Contratos',
    titulo: 'Propostas & Contratos',
    subtitulo: 'Biblioteca de 20 modelos, envio de propostas e contratos com assinatura digital.',
    icon: FileSignature,
    grupo: 'comercial',
  },
  forms: {
    label: 'Formulários',
    titulo: 'Construtor de Formulários',
    subtitulo: 'Formulários conversacionais estilo Typeform para captação e qualificação de leads.',
    icon: FileQuestion,
    grupo: 'comercial',
  },
  clientes: {
    label: 'Clientes',
    titulo: 'Clientes',
    subtitulo: 'Dossiê, contratos e contatos de cada cliente.',
    icon: Briefcase,
    grupo: 'gestao',
  },
  equipe: {
    label: 'Equipe & Produtividade',
    titulo: 'Equipe & Produtividade',
    subtitulo: 'Membros, sócios, papéis e relatório de entregas da equipe.',
    icon: Users2,
    grupo: 'gestao',
  },
  financeiro: {
    label: 'Financeiro',
    titulo: 'Financeiro',
    subtitulo: 'Receitas, despesas e mensalidades dos clientes, com projeção do mês.',
    icon: Wallet,
    grupo: 'gestao',
  },
  publish: {
    label: 'Agendamentos',
    titulo: 'Agendamentos',
    subtitulo: 'Publique ou agende posts, reels e stories na conta selecionada.',
    icon: Send,
    grupo: 'instagram',
  },
  automations: {
    label: 'Automações',
    titulo: 'Automações',
    subtitulo: 'Respostas automáticas no Direct a partir de comentários e mensagens.',
    icon: Workflow,
    grupo: 'instagram',
  },
  contacts: {
    label: 'Audiência & Leads',
    titulo: 'Audiência & Leads',
    subtitulo: 'Pessoas captadas e qualificadas pelas automações.',
    icon: Users,
    grupo: 'instagram',
  },
  inbox: {
    label: 'Inbox',
    titulo: 'Inbox',
    subtitulo: 'Conversas do Direct.',
    icon: MessageCircle,
    grupo: 'instagram',
  },
  metrics: {
    label: 'Métricas',
    titulo: 'Métricas',
    subtitulo: 'Alcance, seguidores e desempenho do conteúdo, direto da Meta.',
    icon: TrendingUp,
    grupo: 'instagram',
  },
  utm: {
    label: 'Links UTM',
    titulo: 'Links UTM',
    subtitulo: 'Links rastreáveis ligados a campanhas e automações.',
    icon: Link2,
    grupo: 'instagram',
  },
} as const;

export type AbaId = keyof typeof TELAS;

export const ABAS = Object.keys(TELAS) as AbaId[];

export function isAbaId(v: string | null | undefined): v is AbaId {
  return !!v && v in TELAS;
}

export type GrupoMenuId = 'operacao' | 'comercial' | 'gestao' | 'instagram';

export const GRUPOS_MENU: { id: GrupoMenuId; label: string }[] = [
  { id: 'operacao', label: 'Operação' },
  { id: 'comercial', label: 'Comercial' },
  { id: 'gestao', label: 'Gestão' },
  { id: 'instagram', label: 'Instagram' },
];

/**
 * Telas que um membro com escopo de clientes enxerga:
 * - esteira (demandas dos seus clientes)
 * - clientes (ficha dos seus clientes)
 * - publish (agendamento e publicação das contas dos seus clientes)
 * - automations (automações das contas dos seus clientes)
 * - contacts (audiência/leads dos seus clientes em modo somente-leitura)
 * O resto é área da agência inteira (CRM, Inbox, Calendário, Métricas, Equipe).
 */
export const ABAS_MEMBRO_ESCOPADO: AbaId[] = [
  'meu_dia',
  'esteira',
  'sites',
  'clientes',
  'publish',
  'automations',
  'contacts',
];

/** Portal do cliente (papel 'cliente'): mesmas telas que page.tsx já liberava. */
const ABAS_PORTAL_CLIENTE: AbaId[] = ['crm', 'inbox', 'contacts'];

/** Telas visíveis para o papel e permissões personalizadas do usuário logado. */
export function abasDoMembro(
  papel: string | null | undefined,
  modulosPermitidos?: string[] | null
): AbaId[] {
  if (papel === 'master') return ABAS;
  if (papel === 'cliente') return ABAS_PORTAL_CLIENTE;

  if (Array.isArray(modulosPermitidos) && modulosPermitidos.length > 0) {
    const permitidas = modulosPermitidos.filter(isAbaId);
    if (!permitidas.includes('meu_dia')) {
      permitidas.unshift('meu_dia');
    }
    return permitidas;
  }

  return ABAS_MEMBRO_ESCOPADO;
}
