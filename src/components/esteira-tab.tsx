'use client';
import { ScrollShadow } from '@/components/ui/scroll-shadow';
import { DataTable } from '@/components/ui/data-table';
import { IconButton } from '@/components/ui/icon-button';
import { Tip } from '@/components/ui/tooltip';
import { AvatarGroup } from '@/components/ui/avatar';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  Plus,
  Search,
  Columns3,
  Layers,
  Send,
  MessageSquare,
  Clock,
  ExternalLink,
  Share2,
  Link2,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  EyeOff,
  Sparkles,
  Grid3X3,
  Edit2,
  Loader2,
  Paperclip,
  MoreHorizontal,
  AlertCircle,
  Archive,
  SlidersHorizontal,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Target,
  FileText,
  Pencil,
} from 'lucide-react';
import { Menu } from '@base-ui/react/menu';
import { corDaEtiqueta, type Etiqueta } from '@/lib/etiquetas';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { ClienteAvatar } from '@/components/cliente-avatar';
import { OnboardingBar } from '@/components/onboarding-bar';
import { HeroGradientPanel, HeroKpiCard } from '@/components/ui/hero-gradient-panel';
import { FeedPreviewGrid } from '@/components/feed-preview-grid';
import { AprovacaoGrid } from '@/components/aprovacao/aprovacao-grid';
import {
  STATUS_LABELS,
  COLUNAS_KANBAN,
  mapearStatusParaColunaKanban,
  PRIORIDADE_CONFIG,
  ehResponsavel,
  idsResponsaveis,
  dataLocal,
  ehDataSemHora,
  type ConteudoItem,
  type StatusConteudo,
  type ArquivoConteudo,
  type PrefillAgendamento,
  compararPorData,
  obterLinkAprovacaoPublico,
} from '@/lib/conteudo';
import { detectarGatilhosDaLegenda } from '@/lib/publish-automation';
import type { Cliente } from '@/lib/clientes';
import type { MembroEquipe } from '@/components/equipe-tab';
import { uploadMediaFile } from '@/lib/storage-upload';
import { confirmDialog } from '@/components/ui/dialog';
import { MoverEtapaMenu } from '@/components/mover-etapa-menu';
import { DuplicarMesSheet } from '@/components/esteira-duplicar-mes-sheet';
import { AprovacaoWhatsappSheet } from '@/components/esteira-aprovacao-whatsapp-sheet';
import { BotaoFiltros, FiltrosMobile, SeletorEtapaMobile, contarFiltros } from '@/components/esteira-mobile';
import { DemandaSheet, ETAPAS_PIPELINE, getEtapaIndex } from '@/components/demanda-sheet';
import { EsteiraPrestacaoContasModal } from '@/components/esteira-prestacao-contas-modal';
import { obterMetaCliente, ehClienteSemMeta } from '@/lib/clientes-metas';

export { ETAPAS_PIPELINE, getEtapaIndex };

export function formatarDataCurta(dataStr?: string | null): string {
  if (!dataStr) return '';
  try {
    const d = new Date(dataStr.includes('T') ? dataStr : `${dataStr}T12:00:00`);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * Progresso visual em % por etapa do pipeline (estilo Kanban moderno):
 * Planejamento ~20% -> Criação ~40% -> Revisão ~55% -> Aprovação ~70% -> Agendamento ~85% -> Publicado/Concluído 100%
 */
export function calcularProgressoDemanda(item: ConteudoItem, colStatus: StatusConteudo): { pct: number; corBarra: string } {
  if (item.concluida || colStatus === 'publicado' || item.status === 'publicado') {
    return { pct: 100, corBarra: 'bg-emerald-500' };
  }
  const statusEfetivo = colStatus || item.status;
  if (statusEfetivo === 'agendamento' || statusEfetivo === 'pronto_publicar' || statusEfetivo === 'revisao_agendamento') {
    return { pct: 85, corBarra: 'bg-sky-500' };
  }
  if (statusEfetivo === 'revisao_cliente') {
    return { pct: 70, corBarra: 'bg-amber-500' };
  }
  if (statusEfetivo === 'revisao_interna' || statusEfetivo === 'revisao_arte') {
    return { pct: 55, corBarra: 'bg-violet-500' };
  }
  if (statusEfetivo === 'criacao_arte' || statusEfetivo === 'copy' || statusEfetivo === 'em_edicao' || statusEfetivo === 'em_gravacao') {
    return { pct: 40, corBarra: 'bg-blue-500' };
  }
  return { pct: 20, corBarra: 'bg-primary' };
}

const COLUNA_CONFIG: Record<
  StatusConteudo,
  {
    corPill: string;
    dot: string;
    bordaColuna: string;
    fundoColuna: string;
  }
> = {
  planejamento: {
    corPill: 'bg-muted/80 text-muted-foreground border-border',
    dot: 'bg-muted-foreground',
    bordaColuna: 'border-border/70',
    fundoColuna: 'bg-accent/20',
  },
  criacao_arte: {
    corPill: 'bg-info-soft text-info border-info-ring',
    dot: 'bg-info',
    bordaColuna: 'border-info/20',
    fundoColuna: 'bg-info-soft/20',
  },
  // Revisão pede atenção (vermelho); Aprovação é a espera do cliente (amarelo); aprovado segue para Agendamento (verde).
  revisao_interna: {
    corPill: 'bg-destructive-soft text-destructive border-destructive-ring',
    dot: 'bg-destructive',
    bordaColuna: 'border-destructive/20',
    fundoColuna: 'bg-destructive-soft/20',
  },
  revisao_cliente: {
    corPill: 'bg-warning-soft text-warning border-warning-ring',
    dot: 'bg-warning',
    bordaColuna: 'border-warning/20',
    fundoColuna: 'bg-warning-soft/20',
  },
  agendamento: {
    corPill: 'bg-primary/15 text-primary border-primary/30',
    dot: 'bg-primary',
    bordaColuna: 'border-primary/25',
    fundoColuna: 'bg-primary/5',
  },
  publicado: {
    corPill: 'bg-success-soft text-success border-success-ring',
    dot: 'bg-success',
    bordaColuna: 'border-success/20',
    fundoColuna: 'bg-success-soft/20',
  },
  copy: {
    corPill: 'bg-info-soft text-info border-info-ring',
    dot: 'bg-info',
    bordaColuna: 'border-info/20',
    fundoColuna: 'bg-info-soft/20',
  },
  em_gravacao: {
    corPill: 'bg-info-soft text-info border-info-ring',
    dot: 'bg-info',
    bordaColuna: 'border-info/20',
    fundoColuna: 'bg-info-soft/20',
  },
  em_edicao: {
    corPill: 'bg-info-soft text-info border-info-ring',
    dot: 'bg-info',
    bordaColuna: 'border-info/20',
    fundoColuna: 'bg-info-soft/20',
  },
  revisao_arte: {
    corPill: 'bg-warning-soft text-warning border-warning-ring',
    dot: 'bg-warning',
    bordaColuna: 'border-warning/20',
    fundoColuna: 'bg-warning-soft/20',
  },
  travado: {
    corPill: 'bg-destructive/15 text-destructive border-destructive/30',
    dot: 'bg-destructive',
    bordaColuna: 'border-destructive/20',
    fundoColuna: 'bg-destructive/5',
  },
  revisao_agendamento: {
    corPill: 'bg-primary/15 text-primary border-primary/30',
    dot: 'bg-primary',
    bordaColuna: 'border-primary/25',
    fundoColuna: 'bg-primary/5',
  },
  pronto_publicar: {
    corPill: 'bg-primary/15 text-primary border-primary/30',
    dot: 'bg-primary',
    bordaColuna: 'border-primary/25',
    fundoColuna: 'bg-primary/5',
  },
};

interface EsteiraTabProps {
  showToast: (message: string, type: 'success' | 'error') => void;
  clienteFiltroId?: string | null;
  itemFocoId?: string | null;
  onClearItemFoco?: () => void;
  onIrParaAgendamento?: (prefill: PrefillAgendamento) => void;
  /** Incrementa pra abrir "Nova demanda" de fora (busca rápida, dashboard). */
  novaDemandaSinal?: number;
}

export default function EsteiraTab({
  showToast,
  clienteFiltroId,
  itemFocoId,
  onClearItemFoco,
  onIrParaAgendamento,
  novaDemandaSinal = 0,
}: EsteiraTabProps) {
  const [items, setItems] = useState<ConteudoItem[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [membros, setMembros] = useState<MembroEquipe[]>([]);
  // Principal + co-responsáveis, na ordem, com nome resolvido pela equipe carregada.
  const pessoasResponsaveis = (item: ConteudoItem) =>
    idsResponsaveis(item)
      .map((id) => (id === item.responsavel?.id ? item.responsavel : membros.find((m) => m.id === id)))
      .filter((m): m is NonNullable<typeof m> => !!m)
      .map((m) => ({ nome: m.nome, foto_url: 'foto_url' in m ? (m.foto_url as string | null | undefined) : null }));
  const [carregando, setCarregando] = useState(true);

  // Filtros
  const [clienteSelecionado, setClienteSelecionado] = useState<string>(clienteFiltroId || 'all');
  const [responsavelFiltro, setResponsavelFiltro] = useState<string>('all');
  const [etiquetaFiltro, setEtiquetaFiltro] = useState<string>('all');
  const [busca, setBusca] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'aprovacao' | 'list' | 'feed'>('kanban');
  const [mesSelecionado, setMesSelecionado] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [ocultarPublicados, setOcultarPublicados] = useState(true);
  const [mostrarArquivados, setMostrarArquivados] = useState(false);

  // Power-up: Limites WIP por coluna (persistido em localStorage)
  const [limitesWip, setLimitesWip] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const salvo = localStorage.getItem('gensbot_kanban_wip_limits');
      return salvo ? JSON.parse(salvo) : {};
    } catch {
      return {};
    }
  });

  function handleDefinirLimiteWip(colStatus: string, label: string) {
    const atual = limitesWip[colStatus] || 0;
    const resposta = window.prompt(
      `Defina o Limite WIP (máximo de demandas em paralelo) para "${label}":\n(Informe um número ou deixe em branco para desativar)`,
      atual > 0 ? String(atual) : ''
    );
    if (resposta === null) return;
    const novoNum = parseInt(resposta.trim(), 10);
    const atualizados = { ...limitesWip };
    if (!isNaN(novoNum) && novoNum > 0) {
      atualizados[colStatus] = novoNum;
    } else {
      delete atualizados[colStatus];
    }
    setLimitesWip(atualizados);
    try {
      localStorage.setItem('gensbot_kanban_wip_limits', JSON.stringify(atualizados));
    } catch {}
    showToast(
      atualizados[colStatus]
        ? `Limite WIP de ${atualizados[colStatus]} ativado para "${label}".`
        : `Limite WIP desativado para "${label}".`,
      'success'
    );
  }

  // Drag and Drop state
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [draggingOverCol, setDraggingOverCol] = useState<StatusConteudo | null>(null);
  const [draggingOverItemId, setDraggingOverItemId] = useState<string | null>(null);

  // Modal da demanda: o mesmo componente cria e edita (DemandaSheet). `chave`
  // muda a cada abertura para o formulário começar do zero; fechar só baixa
  // `aberto`, mantendo a animação de saída.
  const [demanda, setDemanda] = useState<{
    aberto: boolean;
    modo: 'novo' | 'editar';
    item: ConteudoItem | null;
    chave: number;
    clienteInicialId?: string;
    statusInicial?: StatusConteudo;
  }>({ aberto: false, modo: 'novo', item: null, chave: 0 });

  // Modal Prestação de Contas / Comprovante do Mês
  const [modalPrestacaoContasAberto, setModalPrestacaoContasAberto] = useState(false);

  // Modal rápido de edição de meta mensal do cliente
  const [editandoMetaCliente, setEditandoMetaCliente] = useState<{
    clienteId: string;
    nome: string;
    posts_mes: number;
    reels_mes: number;
  } | null>(null);
  const [salvandoMeta, setSalvandoMeta] = useState(false);

  function navegarMes(delta: number) {
    if (mesSelecionado === 'all') {
      setMesSelecionado(new Date().toISOString().slice(0, 7));
      return;
    }
    const [ano, mes] = mesSelecionado.split('-').map(Number);
    const d = new Date(ano, mes - 1 + delta, 1);
    const novoAno = d.getFullYear();
    const novoMes = String(d.getMonth() + 1).padStart(2, '0');
    setMesSelecionado(`${novoAno}-${novoMes}`);
  }

  function formatarRotuloMes(mesYYYYMM: string): string {
    if (mesYYYYMM === 'all') return 'Todos os meses';
    const [ano, mes] = mesYYYYMM.split('-').map(Number);
    const d = new Date(ano, mes - 1, 1);
    const nome = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return nome.charAt(0).toUpperCase() + nome.slice(1);
  }

  async function handleSalvarMetaCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!editandoMetaCliente) return;
    setSalvandoMeta(true);
    try {
      const res = await fetch(`/api/clientes/${editandoMetaCliente.clienteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          posts_mes: Number(editandoMetaCliente.posts_mes) || 0,
          reels_mes: Number(editandoMetaCliente.reels_mes) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar meta.');

      setClientes((prev) =>
        prev.map((c) =>
          c.id === editandoMetaCliente.clienteId
            ? { ...c, posts_mes: Number(editandoMetaCliente.posts_mes) || 0, reels_mes: Number(editandoMetaCliente.reels_mes) || 0 }
            : c
        )
      );
      showToast('Meta contratual atualizada com sucesso!', 'success');
      setEditandoMetaCliente(null);
    } catch (err: any) {
      showToast(err?.message || 'Falha ao atualizar meta contratual.', 'error');
    } finally {
      setSalvandoMeta(false);
    }
  }

  // Modal Duplicar Mês
  const [modalDuplicarAberto, setModalDuplicarAberto] = useState(false);
  const [duplicarClienteId, setDuplicarClienteId] = useState('');
  const [duplicarMesOrigem, setDuplicarMesOrigem] = useState(() => new Date().toISOString().slice(0, 7));
  const [duplicarMesDestino, setDuplicarMesDestino] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 7);
  });
  const [duplicando, setDuplicando] = useState(false);

  // Form states elaborados

  // Rola a página para o topo ao trocar o modo de visualização (Kanban/Lista/Feed) ou ao alternar cliente/item
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.querySelectorAll('main, body, html, [data-scroll-container]').forEach((el) => {
        el.scrollTop = 0;
      });
    }
  }, [viewMode, clienteSelecionado]);

  // Comentários internos e Histórico da Demanda

  // Modal Envio Inteligente para Aprovação (WhatsApp Web Seguro)
  const [modalAprovacaoAberto, setModalAprovacaoAberto] = useState(false);
  const [itemParaAprovacao, setItemParaAprovacao] = useState<ConteudoItem | null>(null);
  const [telefoneAprovacaoCustom, setTelefoneAprovacaoCustom] = useState('');
  const [uploadingAprovacao, setUploadingAprovacao] = useState(false);
  const [enviandoAprovacaoId, setEnviandoAprovacaoId] = useState<string | null>(null);

  // Notion Sync
  const [sincronizandoNotion, setSincronizandoNotion] = useState(false);
  // Celular: filtros numa folha e uma etapa por vez (nada rola para o lado).
  const [filtrosMobileAberto, setFiltrosMobileAberto] = useState(false);
  const [etapaMobile, setEtapaMobile] = useState<string>('planejamento');

  // Carrega clientes, membros e itens
  const [etiquetasLista, setEtiquetasLista] = useState<Etiqueta[]>([]);
  const etiquetasPorId = useMemo(() => new Map(etiquetasLista.map((e) => [e.id, e])), [etiquetasLista]);
  useEffect(() => {
    let vivo = true;
    fetch('/api/etiquetas')
      .then((r) => (r.ok ? r.json() : { etiquetas: [] }))
      .then((c) => vivo && setEtiquetasLista(c.etiquetas ?? []))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [demanda.aberto]);

  async function carregarDados() {
    setCarregando(true);
    try {
      const [resClientes, resConteudo, resEquipe] = await Promise.all([
        fetch('/api/clientes'),
        fetch('/api/conteudo'),
        fetch('/api/equipe').catch(() => ({ ok: false, json: async () => ({}) })),
      ]);

      const dataCli = await resClientes.json();
      const dataCont = await resConteudo.json();
      const dataEq = resEquipe.ok ? await resEquipe.json() : { membros: [] };

      if (resClientes.ok && dataCli.clientes) setClientes(dataCli.clientes);
      if (resConteudo.ok && dataCont.items) setItems(dataCont.items);
      if (dataEq.membros) setMembros(dataEq.membros);
    } catch {
      showToast('Erro ao carregar esteira de conteúdo.', 'error');
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarDados();
  }, []);

  // Sincroniza filtro quando o cliente do Workspace muda externamente
  useEffect(() => {
    setClienteSelecionado(clienteFiltroId || 'all');
  }, [clienteFiltroId]);

  // Foca e abre automaticamente o modal da demanda se itemFocoId for fornecido
  useEffect(() => {
    if (itemFocoId && items.length > 0) {
      const itemEncontrado = items.find((i) => i.id === itemFocoId);
      if (itemEncontrado) {
        handleAbrirModalEditar(itemEncontrado);
        onClearItemFoco?.();
      }
    }
  }, [itemFocoId, items]);

  const totalPublicados = useMemo(() => {
    return items.filter((it) => it.status === 'publicado').length;
  }, [items]);

  const totalArquivados = useMemo(() => {
    return items.filter((it) => !!it.arquivada_em).length;
  }, [items]);

  const itemsFiltrados = useMemo(() => {
    const agora = Date.now();
    const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

    return items.filter((item) => {
      // Demandas arquivadas não aparecem na esteira ativa por padrão
      if (!mostrarArquivados && item.arquivada_em) return false;
      if (mostrarArquivados && !item.arquivada_em) return false;

      if (clienteSelecionado !== 'all' && item.cliente_id !== clienteSelecionado) return false;
      if (responsavelFiltro !== 'all' && !ehResponsavel(item, responsavelFiltro)) return false;
      if (etiquetaFiltro !== 'all' && !(item.etiquetas_ids ?? []).includes(etiquetaFiltro)) return false;

      // Filtro de Mês Selecionado (se não for 'all')
      if (mesSelecionado !== 'all') {
        const mesItem = (
          (item.data_programada && item.data_programada.slice(0, 7)) ||
          (item.publicado_em && item.publicado_em.slice(0, 7)) ||
          (item.mes_referencia && item.mes_referencia.slice(0, 7)) ||
          ''
        );
        if (mesItem !== mesSelecionado) {
          return false;
        }
      }

      if (ocultarPublicados && item.status === 'publicado') return false;

      // Posts publicados há mais de 7 dias não ocupam espaço na tela de publicados apenas quando em visão geral "Todos os meses"
      if (mesSelecionado === 'all' && item.status === 'publicado') {
        const dataPub = item.publicado_em
          ? new Date(item.publicado_em).getTime()
          : item.atualizado_em
          ? new Date(item.atualizado_em).getTime()
          : 0;
        if (dataPub > 0 && agora - dataPub > SETE_DIAS_MS) {
          return false;
        }
      }

      if (busca.trim()) {
        const termo = busca.toLowerCase();
        const matchTitulo = (item.titulo || '').toLowerCase().includes(termo);
        const matchLegenda = (item.legenda || '').toLowerCase().includes(termo);
        const matchCliente = (item.cliente?.nome || '').toLowerCase().includes(termo);
        const matchResp = (item.responsavel?.nome || '').toLowerCase().includes(termo);
        if (!matchTitulo && !matchLegenda && !matchCliente && !matchResp) return false;
      }
      return true;
    }).sort(compararPorData);
  }, [items, clienteSelecionado, responsavelFiltro, etiquetaFiltro, busca, mesSelecionado, ocultarPublicados, mostrarArquivados]);

  // Todas as demandas pertencentes ao mês selecionado (sem ocultar publicados, para métricas e prestação de contas)
  const itensDoMes = useMemo(() => {
    return items.filter((item) => {
      if (item.arquivada_em) return false;
      if (clienteSelecionado !== 'all' && item.cliente_id !== clienteSelecionado) return false;
      if (mesSelecionado !== 'all') {
        const mesItem = (
          (item.data_programada && item.data_programada.slice(0, 7)) ||
          (item.publicado_em && item.publicado_em.slice(0, 7)) ||
          (item.mes_referencia && item.mes_referencia.slice(0, 7)) ||
          ''
        );
        if (mesItem !== mesSelecionado) return false;
      }
      return true;
    });
  }, [items, clienteSelecionado, mesSelecionado]);

  const clienteAtivo = useMemo(() => {
    return clienteSelecionado !== 'all' ? clientes.find((c) => c.id === clienteSelecionado) || null : null;
  }, [clienteSelecionado, clientes]);

  const statsClienteMes = useMemo(() => {
    if (!clienteAtivo) return null;
    const metaContratual = obterMetaCliente(clienteAtivo);
    const semMetaFixa = ehClienteSemMeta(clienteAtivo.nome) || metaContratual === 0;

    const entregues = itensDoMes.filter(
      (it) => it.status === 'publicado' || it.status === 'agendamento' || it.status === 'revisao_agendamento' || it.status === 'pronto_publicar' || it.concluida
    );
    const publicados = itensDoMes.filter((it) => it.status === 'publicado');
    const aguardandoCliente = itensDoMes.filter((it) => it.status === 'revisao_cliente');
    const agendados = itensDoMes.filter((it) => it.status === 'agendamento' || it.status === 'revisao_agendamento' || it.status === 'pronto_publicar');
    const emProducao = itensDoMes.filter(
      (it) =>
        it.status === 'planejamento' ||
        it.status === 'copy' ||
        it.status === 'criacao_arte' ||
        it.status === 'revisao_arte' ||
        it.status === 'em_gravacao' ||
        it.status === 'em_edicao' ||
        it.status === 'revisao_interna' ||
        it.status === 'travado'
    );

    const pct = metaContratual > 0 ? Math.min(100, Math.round((entregues.length / metaContratual) * 100)) : 0;

    return {
      metaContratual,
      semMetaFixa,
      entregues: entregues.length,
      publicados: publicados.length,
      emProducao: emProducao.length,
      aguardandoCliente: aguardandoCliente.length,
      agendados: agendados.length,
      totalMes: itensDoMes.length,
      pct,
    };
  }, [clienteAtivo, itensDoMes]);

  const statsAgenciaMes = useMemo(() => {
    if (clienteSelecionado !== 'all') return null;

    // Apenas clientes com metas oficiais contratadas (exclui HDI, Terra de Oportunidade, etc.)
    const clientesComMeta = clientes.filter(
      (c) => c.ativo !== false && !ehClienteSemMeta(c.nome) && obterMetaCliente(c) > 0
    );
    const metaTotalAgencia = clientesComMeta.reduce((acc, c) => acc + obterMetaCliente(c), 0);

    const idsComMeta = new Set(clientesComMeta.map((c) => c.id));
    const itensDeClientesComMeta = itensDoMes.filter((it) => idsComMeta.has(it.cliente_id));

    const entreguesAgencia = itensDeClientesComMeta.filter(
      (it) => it.status === 'publicado' || it.status === 'agendamento' || it.status === 'revisao_agendamento' || it.status === 'pronto_publicar' || it.concluida
    ).length;

    const publicadosAgencia = itensDeClientesComMeta.filter((it) => it.status === 'publicado').length;

    const resumoPorCliente = clientesComMeta.map((cli) => {
      const itensCli = itensDoMes.filter((it) => it.cliente_id === cli.id);
      const meta = obterMetaCliente(cli);
      const entreguesCli = itensCli.filter(
        (it) => it.status === 'publicado' || it.status === 'agendamento' || it.status === 'revisao_agendamento' || it.status === 'pronto_publicar' || it.concluida
      ).length;
      const pctCli = meta > 0 ? Math.min(100, Math.round((entreguesCli / meta) * 100)) : 0;

      return {
        cliente: cli,
        meta,
        entregues: entreguesCli,
        totalDemandas: itensCli.length,
        pct: pctCli,
      };
    });

    const pctGeral = metaTotalAgencia > 0 ? Math.min(100, Math.round((entreguesAgencia / metaTotalAgencia) * 100)) : 0;

    return {
      metaTotalAgencia,
      entreguesAgencia,
      publicadosAgencia,
      pctGeral,
      resumoPorCliente,
    };
  }, [clienteSelecionado, clientes, itensDoMes]);

  async function handleMudarStatus(
    itemId: string,
    novoStatus: StatusConteudo,
    targetItemId?: string | null,
    moverParaTopo?: boolean
  ) {
    setDraggingItemId(null);
    setDraggingOverCol(null);
    setDraggingOverItemId(null);

    const itemDragged = items.find((i) => i.id === itemId);
    if (!itemDragged) return;

    // Se é a mesma coluna e sem reordenação específica, não altera
    if (!targetItemId && !moverParaTopo && itemDragged.status === novoStatus) return;

    const outrosItens = items.filter((i) => i.id !== itemId);
    const itemAtualizado = { ...itemDragged, status: novoStatus };

    let novosItems: ConteudoItem[] = [];

    if (targetItemId) {
      // Inserir exatamente ANTES do targetItemId no array
      const indexTarget = outrosItens.findIndex((i) => i.id === targetItemId);
      if (indexTarget !== -1) {
        novosItems = [
          ...outrosItens.slice(0, indexTarget),
          itemAtualizado,
          ...outrosItens.slice(indexTarget),
        ];
      } else {
        novosItems = [itemAtualizado, ...outrosItens];
      }
    } else {
      // Padrão (ou moverParaTopo / troca de coluna): insere no TOPO da coluna de destino
      const primeiroDaColunaIndex = outrosItens.findIndex(
        (it) => mapearStatusParaColunaKanban(it.status) === novoStatus
      );
      if (primeiroDaColunaIndex !== -1) {
        novosItems = [
          ...outrosItens.slice(0, primeiroDaColunaIndex),
          itemAtualizado,
          ...outrosItens.slice(primeiroDaColunaIndex),
        ];
      } else {
        novosItems = [itemAtualizado, ...outrosItens];
      }
    }

    novosItems = novosItems.map((it, idx) => ({ ...it, ordem: idx + 1 }));
    setItems(novosItems);

    const novaOrdem = novosItems.find((i) => i.id === itemId)?.ordem || 1;

    try {
      const res = await fetch(`/api/conteudo/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: novoStatus, ordem: novaOrdem }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Erro ao atualizar status');

      if (novoStatus === 'revisao_cliente') {
        if (data?.whatsapp?.enviado) {
          showToast('Demanda em Aprovação! Link disparado automaticamente no WhatsApp do cliente.', 'success');
        } else if (data?.whatsapp?.jaEnviadoRecentemente) {
          showToast('Demanda movida para Aprovação (já enviada recentemente ao WhatsApp).', 'success');
        } else if (data?.whatsapp?.erro) {
          showToast(`Demanda em Aprovação, mas houve um aviso no WhatsApp: ${data.whatsapp.erro}`, 'error');
        } else {
          showToast('Demanda enviada para Aprovação!', 'success');
        }
      } else {
        const msgFeedback = moverParaTopo
          ? 'Demanda movida para o topo da coluna!'
          : `Demanda organizada em ${STATUS_LABELS[novoStatus].label}`;
        showToast(msgFeedback, 'success');
      }

      // Regra do responsável: demanda sem responsável fica com quem a moveu.
      if (data?.responsavel_atribuido) {
        setItems((lista) => lista.map((i) => (i.id === itemId ? { ...i, responsavel_id: data.responsavel_atribuido.id } : i)));
        showToast(`Você agora é o responsável por esta demanda (a entrega conta para você).`, 'success');
      }
    } catch {
      carregarDados();
      showToast('Erro ao atualizar posição.', 'error');
    }
  }

  // Disparo 100% Automático de Aprovação via WhatsApp
  async function handleEnviarParaAprovacao(item: ConteudoItem, reenviar = false) {
    if (enviandoAprovacaoId === item.id) return;
    setEnviandoAprovacaoId(item.id);

    const statusAnterior = item.status;
    const jaEstavaEmAprovacao = statusAnterior === 'revisao_cliente';

    // Otimista: se ainda não está em revisao_cliente, reflete instantaneamente no Kanban
    if (!jaEstavaEmAprovacao) {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, status: 'revisao_cliente' } : i))
      );
    }

    try {
      const res = await fetch(`/api/conteudo/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'revisao_cliente',
          reenviar_whatsapp: reenviar || jaEstavaEmAprovacao,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar para aprovação.');

      if (data.item) {
        setItems((prev) => prev.map((i) => (i.id === data.item.id ? data.item : i)));
      }

      if (data.whatsapp?.enviado) {
        showToast(
          reenviar || jaEstavaEmAprovacao
            ? 'Mensagem e link de aprovação reenviados no grupo de WhatsApp!'
            : 'Demanda enviada para Aprovação! Link disparado automaticamente no WhatsApp.',
          'success'
        );
      } else if (data.whatsapp?.jaEnviadoRecentemente) {
        showToast('Demanda em Aprovação (mensagem já disparada recentemente ao WhatsApp).', 'success');
      } else if (data.whatsapp?.aviso) {
        showToast('Demanda movida para Aprovação! Você pode copiar o link ou enviar manualmente pelo WhatsApp.', 'success');
      } else if (data.whatsapp?.erro) {
        showToast(
          `Demanda movida para Aprovação, mas houve um aviso no WhatsApp: ${data.whatsapp.erro}`,
          'error'
        );
      } else {
        showToast('Demanda movida para Aprovação com sucesso!', 'success');
      }
    } catch (err: any) {
      // Reverte estado otimista caso falhe
      if (!jaEstavaEmAprovacao) {
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, status: statusAnterior } : i))
        );
      }
      showToast(err?.message || 'Erro ao enviar para aprovação.', 'error');
    } finally {
      setEnviandoAprovacaoId(null);
    }
  }

  // Helper para upload de mídias direto no Supabase Storage (bucket 'post-media')
  async function handleUploadArquivos(fileList: FileList | File[]): Promise<ArquivoConteudo[]> {
    const files = Array.from(fileList);
    const novos: ArquivoConteudo[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const res = await uploadMediaFile(f, 'conteudo');
      novos.push({
        id: crypto.randomUUID(),
        url: res.url,
        tipo: res.tipo,
        ordem: i + 1,
        nome: res.nome,
      });
    }
    return novos;
  }

  // Fallback manual para compartilhamento / WhatsApp Web Seguro se necessário
  function handleAbrirModalAprovacao(item: ConteudoItem) {
    setItemParaAprovacao(item);
    const contatos = item.cliente?.contatos || [];
    const grupo = contatos.find((c) => c.e_grupo_whatsapp && c.telefone);
    const primeiro = contatos.find((c) => c.telefone);
    const tel = grupo?.telefone || primeiro?.telefone || (item.cliente as any)?.whatsapp_grupo_id || '';
    setTelefoneAprovacaoCustom(tel);
    setModalAprovacaoAberto(true);
  }

  async function handleToggleConcluidaCard(it: ConteudoItem) {
    const nova = !it.concluida;
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, concluida: nova } : x)));
    try {
      await fetch(`/api/conteudo/${it.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ concluida: nova }),
      });
      showToast(nova ? 'Demanda marcada como concluída!' : 'Demanda reaberta.', 'success');
    } catch {
      showToast('Erro ao atualizar demanda.', 'error');
    }
  }

  // Envio Direto para Tela de Agendamento (Creator Studio)
  function handleLevarParaAgendamento(item: ConteudoItem) {
    if (!onIrParaAgendamento) {
      showToast('Navegador de agendamento não configurado.', 'error');
      return;
    }
    const mediaUrls = (item.arquivos || []).map((a) => a.url);
    const clienteContaId = (item.cliente as any)?.instagram_user_id || null;
    const clienteUsername = (item.cliente as any)?.instagram_username || (item.cliente as any)?.instagram_accounts?.instagram_username || null;
    const clienteAccountId = (item.cliente as any)?.instagram_account_id || null;

    let autoConfig = item.automacao_config || null;
    if (!autoConfig && item.legenda) {
      const det = detectarGatilhosDaLegenda(item.legenda);
      if (det.detected && det.keyword) {
        autoConfig = {
          enabled: true,
          keywords: [det.keyword],
          match_type: 'contains',
          welcome_dm: det.suggestedDm,
          public_replies: [det.suggestedPublicReply],
        };
      }
    }

    const prefill: PrefillAgendamento = {
      conteudoId: item.id,
      clienteNome: item.cliente?.nome || 'Cliente',
      instagramAccountId: clienteAccountId,
      instagramUserId: clienteContaId || clienteUsername,
      kind: item.tipo === 'reel' ? 'reels' : item.tipo === 'story' ? 'story' : 'post',
      mediaUrls,
      caption: item.legenda || '',
      scheduledAt: item.data_programada || null,
      titulo: item.titulo || 'Publicação',
      automationConfig: autoConfig,
      coverUrl: item.tipo === 'reel' ? item.cover_url || null : null,
    };
    onIrParaAgendamento(prefill);
    showToast(`Demanda "${item.titulo}" enviada para Agendamentos!`, 'success');
  }

  function handleCopiarLinkAprovacao(token?: string | null) {
    if (!token) {
      showToast('Esta demanda ainda não possui link de aprovação.', 'error');
      return;
    }
    const link = obterLinkAprovacaoPublico(token);
    navigator.clipboard.writeText(link);
    showToast('Link de aprovação copiado! Pronto para colar no WhatsApp com prévia visual.', 'success');
  }

  // Abre o modal no modo "novo" (cliente do filtro atual, ou o primeiro)
  function handleAbrirModalNovo(statusInicial?: StatusConteudo) {
    const clienteInicialId = clienteSelecionado !== 'all' ? clienteSelecionado : clientes[0]?.id || '';
    setDemanda((d) => ({ aberto: true, modo: 'novo', item: null, chave: d.chave + 1, clienteInicialId, statusInicial }));
  }

  // Pedido externo de "Nova demanda": abre assim que os dados (clientes,
  // equipe) terminam de carregar, uma vez por sinal.
  const sinalAtendidoRef = useRef(0);
  useEffect(() => {
    if (novaDemandaSinal > sinalAtendidoRef.current && !carregando) {
      sinalAtendidoRef.current = novaDemandaSinal;
      handleAbrirModalNovo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [novaDemandaSinal, carregando]);

  async function handleDuplicarMes(e: React.FormEvent) {
    e.preventDefault();
    if (!duplicarClienteId) {
      showToast('Selecione o cliente para duplicar o mês.', 'error');
      return;
    }
    if (!duplicarMesOrigem || !duplicarMesDestino) {
      showToast('Informe os meses de origem e destino.', 'error');
      return;
    }
    if (duplicarMesOrigem === duplicarMesDestino) {
      showToast('O mês de destino deve ser diferente do mês de origem.', 'error');
      return;
    }

    setDuplicando(true);
    try {
      const res = await fetch('/api/conteudo/duplicar-mes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_id: duplicarClienteId,
          mes_origem: duplicarMesOrigem,
          mes_destino: duplicarMesDestino,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast(`${data.duplicados} demandas duplicadas com sucesso para ${duplicarMesDestino}!`, 'success');
      setModalDuplicarAberto(false);
      await carregarDados();
    } catch (err: any) {
      showToast(err.message || 'Erro ao duplicar mês de conteúdo.', 'error');
    } finally {
      setDuplicando(false);
    }
  }

  async function handleExcluirDemanda(item: { id: string }) {
    const ok = await confirmDialog({
      title: 'Excluir esta demanda?',
      description: 'Ela sai da esteira e do link da cliente. Se veio do Notion, não volta na próxima sincronização.',
      confirmLabel: 'Excluir demanda',
      tone: 'destructive',
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/conteudo/${item.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erro ao excluir demanda.');
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      showToast('Demanda excluída da esteira.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir.', 'error');
    }
  }

  function handleAbrirModalEditar(item: ConteudoItem) {
    setDemanda((d) => ({ aberto: true, modo: 'editar', item, chave: d.chave + 1 }));
  }

  function fecharDemanda() {
    setDemanda((d) => ({ ...d, aberto: false }));
  }

  async function sincronizarNotion() {
              setSincronizandoNotion(true);
              try {
                const res = await fetch('/api/cron/notion-sync', { method: 'POST' });
                const text = await res.text();
                let data: any = {};
                try {
                  data = JSON.parse(text);
                } catch {
                  data = { error: text };
                }

                if (res.ok && data.success) {
                  showToast(`Notion sincronizado! ${data.totalCreated || 0} criados, ${data.totalUpdated || 0} atualizados.`, 'success');
                  carregarDados();
                } else {
                  throw new Error(data.error || data.message || 'Falha ao sincronizar.');
                }
              } catch (err: any) {
                showToast(err.message || 'Erro ao sincronizar com o Notion.', 'error');
              } finally {
                setSincronizandoNotion(false);
              }
  }

  return (
    <div className="flex flex-col gap-6 animate-fade-in pb-12">
      <FiltrosMobile
        aberto={filtrosMobileAberto}
        onFechar={() => setFiltrosMobileAberto(false)}
        clientes={clientes.map((c) => ({ id: c.id, nome: c.nome }))}
        clienteTravado={!!clienteFiltroId}
        clienteSelecionado={clienteSelecionado}
        onCliente={setClienteSelecionado}
        membros={membros.map((m) => ({ id: m.id, nome: m.nome }))}
        responsavel={responsavelFiltro}
        onResponsavel={setResponsavelFiltro}
        etiquetas={etiquetasLista.map((e) => ({ id: e.id, nome: e.nome }))}
        etiquetaSelecionada={etiquetaFiltro}
        onEtiqueta={setEtiquetaFiltro}
        modo={viewMode === 'aprovacao' ? 'kanban' : viewMode}
        onModo={setViewMode}
        mostrarPublicados={!ocultarPublicados}
        onMostrarPublicados={(v) => setOcultarPublicados(!v)}
        totalPublicados={totalPublicados}
        mesSelecionado={mesSelecionado === 'all' ? '' : mesSelecionado}
        onMesSelecionado={(m) => setMesSelecionado(m || 'all')}
        sincronizando={sincronizandoNotion}
        onSincronizar={sincronizarNotion}
      />

      {/* 0. Painel Hero Gradient da Esteira de Produção */}
      <HeroGradientPanel
        eyebrow="Operação de Conteúdo"
        title={clienteAtivo ? `Esteira · ${clienteAtivo.nome}` : 'Demandas & Aprovação'}
        badge={`${itemsFiltrados.length} ${itemsFiltrados.length === 1 ? 'demanda' : 'demandas'} na visão`}
        badgeIcon={Layers}
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <HeroKpiCard
            label="Em Produção"
            icon={Sparkles}
            iconTone="violet"
            value={itemsFiltrados.filter((it) => {
              const c = mapearStatusParaColunaKanban(it.status);
              return c === 'planejamento' || c === 'criacao_arte' || c === 'revisao_interna';
            }).length}
          />
          <HeroKpiCard
            label="Aguardando Cliente"
            icon={Clock}
            iconTone="amber"
            value={itemsFiltrados.filter((it) => mapearStatusParaColunaKanban(it.status) === 'revisao_cliente').length}
          />
          <HeroKpiCard
            label="Prontas / Agendadas"
            icon={Calendar}
            iconTone="sky"
            value={itemsFiltrados.filter((it) => mapearStatusParaColunaKanban(it.status) === 'agendamento').length}
          />
          <HeroKpiCard
            label="Publicadas"
            icon={CheckCircle2}
            iconTone="emerald"
            valueTone="success"
            value={totalPublicados}
          />
        </div>
      </HeroGradientPanel>

      {/* 1. Header de Ações & Filtros em Linha Única */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-3 rounded-2xl border border-border shadow-2xs min-w-0 max-w-full">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto min-w-0">
          {/* Busca em pílula Orkestrya */}
          <div className="relative w-48 sm:w-60 max-md:min-w-0 max-md:flex-1 max-md:w-auto">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Buscar demandas..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-9 h-9 text-xs rounded-full max-md:h-11 max-md:text-sm"
            />
          </div>
          <div className="md:hidden">
            <BotaoFiltros
              quantidade={contarFiltros({ clienteSelecionado, clienteTravado: !!clienteFiltroId, responsavel: responsavelFiltro, modo: viewMode === 'aprovacao' ? 'kanban' : viewMode, etiqueta: etiquetaFiltro })}
              onClick={() => setFiltrosMobileAberto(true)}
            />
          </div>

          {/* Filtro Cliente (Travado quando há cliente ativo no Workspace) */}
          {clienteFiltroId ? (
            (() => {
              const cAtivo = clientes.find((c) => c.id === clienteFiltroId);
              return (
                <div className="max-md:hidden flex items-center gap-2 px-2.5 py-1 bg-accent/60 rounded-xl border border-border text-xs">
                  <ClienteAvatar
                    nome={cAtivo?.nome || 'Cliente'}
                    cor={cAtivo?.cor}
                    fotoUrl={cAtivo?.foto_url}
                    tamanho="xs"
                  />
                  <span className="font-bold text-foreground truncate max-w-[120px]">
                    {cAtivo?.nome || 'Cliente'}
                  </span>
                </div>
              );
            })()
          ) : (
            <Select
              value={clienteSelecionado}
              onChange={(e) => setClienteSelecionado(e.target.value)}
              className="h-9 text-xs w-40 sm:w-44 max-md:hidden"
            >
              <option value="all">Todos os clientes</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          )}

          {/* Filtro Responsável */}
          {membros.length > 0 && (
            <Select
              value={responsavelFiltro}
              onChange={(e) => setResponsavelFiltro(e.target.value)}
              className="h-9 text-xs w-36 sm:w-40 max-md:hidden"
            >
              <option value="all">Toda a equipe</option>
              {membros.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </Select>
          )}

          {/* Filtro Etiqueta */}
          {etiquetasLista.length > 0 && (
            <Select
              value={etiquetaFiltro}
              onChange={(e) => setEtiquetaFiltro(e.target.value)}
              className="h-9 text-xs w-36 sm:w-40 max-md:hidden"
            >
              <option value="all">Todas as etiquetas</option>
              {etiquetasLista.map((et) => (
                <option key={et.id} value={et.id}>
                  🏷️ {et.nome}
                </option>
              ))}
            </Select>
          )}
        </div>

        {/* Linha Única de Botões de Ação */}
        <div className="max-md:hidden flex items-center gap-2 flex-wrap min-w-0 max-w-full">
          {/* Seletor e Navegador de Mês Ativo */}
          <div className="flex items-center gap-1 bg-accent/60 p-1 rounded-xl border border-border shadow-2xs">
            <Tip label="Mês anterior">
              <button
                type="button"
                onClick={() => navegarMes(-1)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </Tip>

            <input
              type="month"
              value={mesSelecionado === 'all' ? '' : mesSelecionado}
              onChange={(e) => setMesSelecionado(e.target.value || 'all')}
              className="h-7 text-xs px-2 rounded-lg bg-background border border-input text-foreground font-mono focus:outline-hidden focus:ring-1 focus:ring-primary shadow-2xs cursor-pointer"
              title="Mês de referência das demandas"
            />

            <Tip label="Próximo mês">
              <button
                type="button"
                onClick={() => navegarMes(1)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                aria-label="Próximo mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </Tip>

            {mesSelecionado !== 'all' ? (
              <Tip label="Ver demandas de todos os meses">
                <button
                  type="button"
                  onClick={() => setMesSelecionado('all')}
                  className="px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg transition-colors cursor-pointer"
                >
                  Todos
                </button>
              </Tip>
            ) : (
              <button
                type="button"
                onClick={() => setMesSelecionado(new Date().toISOString().slice(0, 7))}
                className="px-2 py-1 text-[11px] font-bold text-primary bg-primary/20 rounded-lg border border-primary/30 transition-colors cursor-pointer"
              >
                Mês Atual
              </button>
            )}
          </div>

          {/* Alternador Kanban / Aprovação / Lista / Feed 3x3 */}
          <div className="flex items-center gap-1 bg-accent/60 p-1 rounded-xl border border-border">
            <Tip label={"Visualização em Kanban"}><button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'kanban'
                  ? 'bg-primary/20 text-primary border border-primary/30 shadow-2xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`} aria-label={"Visualização em Kanban"}
            >
              <Columns3 className="w-4 h-4" />
              <span className="hidden lg:inline text-xs">Kanban</span>
            </button></Tip>
            <Tip label={"Galeria de Aprovação de Posts"}><button
              type="button"
              onClick={() => setViewMode('aprovacao')}
              className={`p-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'aprovacao'
                  ? 'bg-primary/20 text-primary border border-primary/30 shadow-2xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`} aria-label={"Galeria de Aprovação de Posts"}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span className="hidden sm:inline text-xs">Aprovação</span>
            </button></Tip>
            <Tip label={"Visualização em Lista"}><button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-primary/20 text-primary border border-primary/30 shadow-2xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`} aria-label={"Visualização em Lista"}
            >
              <Layers className="w-4 h-4" />
            </button></Tip>
            <Tip label={"Visualização Preview de Feed 3x3"}><button
              type="button"
              onClick={() => setViewMode('feed')}
              className={`p-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'feed'
                  ? 'bg-primary/20 text-primary border border-primary/30 shadow-2xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`} aria-label={"Visualização Preview de Feed 3x3"}
            >
              <Grid3X3 className="w-4 h-4" />
              <span className="hidden sm:inline text-xs">Feed 3x3</span>
            </button></Tip>
          </div>

          {/* Menu de Ferramentas da Esteira (Notion, Duplicar Mês) */}
          <Menu.Root>
            <Menu.Trigger
              aria-label="Ferramentas da esteira"
              title="Mais ferramentas e ações"
              className="grid place-items-center size-9 rounded-xl border border-border bg-accent/30 text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer transition-colors shadow-2xs"
            >
              <MoreHorizontal className="size-4" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-[80]">
                <Menu.Popup className="min-w-56 rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 data-starting-style:opacity-0 data-starting-style:scale-95">
                  <Menu.Item
                    onClick={sincronizarNotion}
                    disabled={sincronizandoNotion}
                    className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs cursor-pointer outline-none data-highlighted:bg-accent"
                  >
                    <Sparkles className={`size-3.5 text-primary ${sincronizandoNotion ? 'animate-spin' : ''}`} />
                    <span className="flex-1">{sincronizandoNotion ? 'Sincronizando...' : 'Sincronizar com Notion'}</span>
                  </Menu.Item>
                  <Menu.Item
                    onClick={() => {
                      if (clienteSelecionado !== 'all') {
                        setDuplicarClienteId(clienteSelecionado);
                      }
                      setModalDuplicarAberto(true);
                    }}
                    className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs cursor-pointer outline-none data-highlighted:bg-accent"
                  >
                    <Layers className="size-3.5 text-brand-text" />
                    <span className="flex-1">Duplicar demandas do mês...</span>
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>

          {/* Toggle Ocultar/Exibir Publicados */}
          {totalPublicados > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOcultarPublicados((prev) => !prev)}
              className={`rounded-xl shadow-2xs h-9 text-xs font-bold transition-ui cursor-pointer ${
                ocultarPublicados
                  ? 'bg-accent/40 text-muted-foreground border-border hover:text-foreground'
                  : 'bg-success-soft text-success border-success-ring'
              }`}
              title={ocultarPublicados ? 'Clique para exibir as postagens publicadas' : 'Clique para ocultar as postagens publicadas da esteira'}
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
              <span>{ocultarPublicados ? `Publicados Ocultos (${totalPublicados})` : `Exibindo Publicados (${totalPublicados})`}</span>
            </Button>
          )}

          {/* Toggle Ocultar/Exibir Arquivados */}
          {totalArquivados > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMostrarArquivados((prev) => !prev)}
              className={`rounded-xl shadow-2xs h-9 text-xs font-bold transition-ui cursor-pointer ${
                mostrarArquivados
                  ? 'bg-warning-soft text-warning border-warning-ring'
                  : 'bg-accent/40 text-muted-foreground border-border hover:text-foreground'
              }`}
              title={mostrarArquivados ? 'Voltar para as demandas ativas da esteira' : 'Ver demandas arquivadas'}
            >
              <Archive className="w-3.5 h-3.5 mr-1.5" />
              <span>{mostrarArquivados ? 'Ver Ativas' : `Arquivadas (${totalArquivados})`}</span>
            </Button>
          )}

          {/* Botão Nova Demanda */}
          <Button
            onClick={() => handleAbrirModalNovo()}
            variant="primary"
            size="sm"
            className="rounded-xl shadow-xs h-9 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 border border-primary/30 shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5 text-primary-foreground" />
            Nova Demanda
          </Button>
        </div>
      </div>

      {/* Régua de Etapas de Onboarding & Banner de Ações Rápidas do Cliente Ativo */}
      {clienteAtivo && (
        <div className="flex flex-col gap-3.5">
          <OnboardingBar
            cliente={clienteAtivo}
            onAtualizarCliente={(cAtualizado) => {
              setClientes((prev) => prev.map((cl) => (cl.id === cAtualizado.id ? cAtualizado : cl)));
            }}
            showToast={showToast}
          />

          <div className="flex flex-col gap-4 p-4 rounded-2xl bg-card border border-border shadow-2xs">
            {/* Linha Principal: Identificação do Cliente & Ações */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <ClienteAvatar nome={clienteAtivo.nome} cor={clienteAtivo.cor} fotoUrl={clienteAtivo.foto_url} tamanho="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-foreground">{clienteAtivo.nome}</span>
                    <span className="text-xs font-mono text-muted-foreground bg-accent px-2 py-0.5 rounded-md border border-border">
                      {itemsFiltrados.length} {itemsFiltrados.length === 1 ? 'demanda' : 'demandas'}
                    </span>
                    <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                      {formatarRotuloMes(mesSelecionado)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <p className="text-xs text-muted-foreground">
                      {clienteAtivo.nicho || 'Cliente da Agência'}
                    </p>
                    {statsClienteMes && (
                      <>
                        <span className="text-muted-foreground/60 text-xs">·</span>
                        {statsClienteMes.semMetaFixa ? (
                          <span className="text-xs font-medium text-muted-foreground bg-accent px-2 py-0.5 rounded-md border border-border">
                            Escopo sob demanda / sem quota fixa
                          </span>
                        ) : (
                          <div className="flex items-center gap-1 text-xs font-semibold text-foreground">
                            <Target className="size-3 text-primary" />
                            <span>
                              Meta: {statsClienteMes.metaContratual} posts/mês
                            </span>
                            <Tip label="Editar meta contratual deste cliente">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditandoMetaCliente({
                                    clienteId: clienteAtivo.id,
                                    nome: clienteAtivo.nome,
                                    posts_mes: clienteAtivo.posts_mes || 0,
                                    reels_mes: clienteAtivo.reels_mes || 0,
                                  })
                                }
                                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                                data-compact="true"
                                aria-label="Editar meta contratual"
                              >
                                <Pencil className="size-3" />
                              </button>
                            </Tip>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalPrestacaoContasAberto(true)}
                  className="rounded-xl text-xs h-8.5 font-bold border-emerald-500/30 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 mr-1.5" />
                  Prestação de Contas
                </Button>

                <Button
                  type="button"
                  variant={viewMode === 'feed' ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('feed')}
                  className="rounded-xl text-xs h-8.5 font-semibold"
                >
                  <Grid3X3 className="w-3.5 h-3.5 mr-1.5" />
                  Ver Grade Feed 3x3
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const token = clienteAtivo.token_aprovacao_mes || clienteAtivo.id;
                    const url = `${obterLinkAprovacaoPublico(token, 'mes')}?mes=${mesSelecionado}`;
                    navigator.clipboard.writeText(url);
                    showToast(`Link de ${formatarRotuloMes(mesSelecionado)} copiado!`, 'success');
                  }}
                  className="rounded-xl text-xs h-8.5 font-semibold"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5" />
                  Link do mês
                </Button>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const token = clienteAtivo.token_aprovacao_mes || clienteAtivo.id;
                    const url = `${obterLinkAprovacaoPublico(token, 'mes')}?mes=${mesSelecionado}`;
                    const msg = `Olá ${clienteAtivo.nome}! Segue o link de prestação de contas e prévias de ${formatarRotuloMes(mesSelecionado)} para conferência e aprovação:\n\n${url}`;
                    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
                  }}
                  className="rounded-xl text-xs h-8.5 font-bold bg-success hover:bg-success/90 text-success-foreground active:scale-[0.98]"
                >
                  <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                  Enviar no WhatsApp
                </Button>
              </div>
            </div>

            {/* Linha de Progresso & Mini-KPIs de Status */}
            {statsClienteMes && (
              <div className="flex flex-col gap-2.5 pt-3 border-t border-border/60">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-foreground">
                      Progresso de Entregas no Mês:
                    </span>
                    <span className="font-mono font-bold text-primary">
                      {!statsClienteMes.semMetaFixa && statsClienteMes.metaContratual > 0
                        ? `${statsClienteMes.entregues} de ${statsClienteMes.metaContratual} postagens (${statsClienteMes.pct}%)`
                        : `${statsClienteMes.entregues} postagens concluídas`}
                    </span>
                    {!statsClienteMes.semMetaFixa && statsClienteMes.pct >= 100 && statsClienteMes.metaContratual > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                        <CheckCircle2 className="size-3" /> Meta Contratual Batida! 🎯
                      </span>
                    )}
                  </div>

                  {/* Pílulas de Status do Mês */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      🟡 Produção: {statsClienteMes.emProducao}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      🔵 No Cliente: {statsClienteMes.aguardandoCliente}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-400 border border-purple-500/20">
                      🟣 Agendadas: {statsClienteMes.agendados}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      🟢 Publicadas: {statsClienteMes.publicados}
                    </span>
                  </div>
                </div>

                {/* Barra de Progresso Visual */}
                {!statsClienteMes.semMetaFixa && statsClienteMes.metaContratual > 0 && (
                  <div className="h-2.5 w-full bg-accent rounded-full overflow-hidden border border-border/40">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        statsClienteMes.pct >= 100
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                          : 'bg-gradient-to-r from-primary to-emerald-500'
                      }`}
                      style={{ width: `${statsClienteMes.pct}%` }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visão Consolidada de Entregas da Agência no Mês (quando nenhum cliente específico está filtrado) */}
      {!clienteAtivo && statsAgenciaMes && (
        <div className="flex flex-col gap-3.5 p-4 rounded-2xl bg-card border border-border shadow-2xs min-w-0 max-w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-primary uppercase tracking-wider">Acompanhamento da Agência</span>
                <span className="text-xs text-muted-foreground">· {formatarRotuloMes(mesSelecionado)}</span>
              </div>
              <h3 className="text-base font-bold text-foreground mt-0.5">
                Saúde de Entregas Mensais por Cliente
              </h3>
            </div>

            <div className="flex items-center gap-2 min-w-0 max-w-full">
              <span className="text-xs font-mono font-bold text-foreground bg-accent px-3 py-1 rounded-xl border border-border break-words">
                Total Agência: {statsAgenciaMes.entreguesAgencia} de {statsAgenciaMes.metaTotalAgencia} entregas ({statsAgenciaMes.pctGeral}%)
              </span>
            </div>
          </div>

          {/* Barra de progresso geral */}
          {statsAgenciaMes.metaTotalAgencia > 0 && (
            <div className="h-2 w-full bg-accent rounded-full overflow-hidden border border-border/40">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-500 transition-all duration-700"
                style={{ width: `${statsAgenciaMes.pctGeral}%` }}
              />
            </div>
          )}

          {/* Grid de clientes com mini-barras */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 mt-1">
            {statsAgenciaMes.resumoPorCliente.map((item) => (
              <button
                key={item.cliente.id}
                type="button"
                onClick={() => setClienteSelecionado(item.cliente.id)}
                className="w-full min-w-0 flex flex-col gap-2 p-3 rounded-xl bg-accent/40 hover:bg-accent/80 border border-border/80 transition-all text-left cursor-pointer group hover:border-primary/40 hover:shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClienteAvatar nome={item.cliente.nome} cor={item.cliente.cor} fotoUrl={item.cliente.foto_url} tamanho="xs" />
                    <span className="text-xs font-bold text-foreground truncate group-hover:text-primary transition-colors">
                      {item.cliente.nome}
                    </span>
                  </div>
                  {item.pct >= 100 && (
                    <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md border border-emerald-500/20 shrink-0">
                      🎯 Meta Batida
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                  <span>
                    {item.meta > 0 ? `${item.entregues} / ${item.meta} entregas` : `${item.entregues} entregas`}
                  </span>
                  <span className="font-bold text-foreground">
                    {item.meta > 0 ? `${item.pct}%` : 'Sem meta'}
                  </span>
                </div>

                <div className="h-1.5 w-full bg-background rounded-full overflow-hidden border border-border/40">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      item.pct >= 100 ? 'bg-emerald-400' : 'bg-primary'
                    }`}
                    style={{ width: `${Math.min(100, item.pct)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. Visualização Kanban, Lista ou Feed 3x3 */}
      {carregando ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="h-64 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : viewMode === 'feed' ? (
        clienteAtivo ? (
          <FeedPreviewGrid
            cliente={clienteAtivo}
            items={items}
            mesSelecionado={mesSelecionado}
            onAbrirEdicao={handleAbrirModalEditar}
            showToast={showToast}
            onAtualizarCliente={(cAtualizado) => {
              setClientes((prev) => prev.map((cl) => (cl.id === cAtualizado.id ? cAtualizado : cl)));
            }}
          />
        ) : (
          <div className="p-10 text-center rounded-2xl border border-dashed border-border bg-card/60 flex flex-col items-center justify-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Grid3X3 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-foreground">
              Selecione um cliente para visualizar o Feed 3x3
            </h3>
            <p className="text-xs text-muted-foreground max-w-md">
              A grade 3x3 simula o perfil oficial do Instagram do cliente no mês selecionado. Escolha um cliente para visualizar e organizar:
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-2 max-w-xl">
              {clientes.map((c) => (
                <Button
                  key={c.id}
                  variant="outline"
                  size="sm"
                  onClick={() => setClienteSelecionado(c.id)}
                  className="rounded-xl text-xs"
                >
                  <ClienteAvatar nome={c.nome} cor={c.cor} fotoUrl={c.foto_url} tamanho="xs" />
                  <span className="ml-1.5 font-medium">{c.nome}</span>
                </Button>
              ))}
            </div>
          </div>
        )
      ) : itemsFiltrados.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Nenhuma demanda encontrada"
          description="Crie um novo carrossel, reels ou post para acompanhar na esteira de produção e aprovação."
          action={{
            label: 'Criar Demanda',
            icon: Plus,
            onClick: handleAbrirModalNovo,
          }}
        />
      ) : viewMode === 'aprovacao' ? (
        <AprovacaoGrid
          items={itemsFiltrados}
          onAbrirItem={handleAbrirModalEditar}
          onCopiarLink={(token) => {
            if (token) handleCopiarLinkAprovacao(token);
          }}
          onEnviarWhatsApp={(it, reenviar) => handleEnviarParaAprovacao(it, reenviar)}
          enviandoId={enviandoAprovacaoId}
        />
      ) : viewMode === 'kanban' ? (
        <>
        {/* No celular, uma coluna por tela: o seletor mostra em que etapa você está e pula direto */}
        <div className="sm:hidden">
          <SeletorEtapaMobile
            etapas={COLUNAS_KANBAN.filter((col) => !ocultarPublicados || col !== 'publicado').map((col) => ({
              id: col,
              rotulo: STATUS_LABELS[col].label,
              total: itemsFiltrados.filter((it) => mapearStatusParaColunaKanban(it.status) === col).length,
            }))}
            atual={etapaMobile}
            onEscolher={setEtapaMobile}
          />
        </div>
        <ScrollShadow className="flex gap-4 pb-6 pt-1 select-none">
          {COLUNAS_KANBAN.filter((col) => !ocultarPublicados || col !== 'publicado').map((colStatus) => {
            const itensDaColuna = itemsFiltrados.filter((it) => mapearStatusParaColunaKanban(it.status) === colStatus);
            const info = STATUS_LABELS[colStatus];
            const colConfig = COLUNA_CONFIG[colStatus] || COLUNA_CONFIG.planejamento;
            const isOver = draggingOverCol === colStatus;

            return (
              <div
                key={colStatus}
                id={`coluna-${colStatus}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (draggingOverCol !== colStatus) setDraggingOverCol(colStatus);
                }}
                onDragLeave={() => {
                  if (draggingOverCol === colStatus) setDraggingOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDraggingOverCol(null);
                  setDraggingItemId(null);
                  const itemId = e.dataTransfer.getData('text/plain');
                  if (itemId) handleMudarStatus(itemId, colStatus);
                }}
                className={`${colStatus === etapaMobile ? '' : 'max-sm:hidden'} max-sm:w-full sm:flex-1 sm:basis-72 sm:min-w-72 snap-start shrink-0 flex flex-col gap-3 p-3 rounded-3xl border transition-all duration-200 min-h-60 sm:min-h-[540px] ${
                  isOver
                    ? 'bg-primary/10 border-primary ring-2 ring-primary/25 shadow-md'
                    : `${colConfig.fundoColuna} ${colConfig.bordaColuna}`
                }`}
              >
                {/* Cabeçalho da Coluna Estilo Pílula Bicolor (Linear / NovaBoard) */}
                <div className="flex items-center justify-between px-1 py-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border shadow-2xs ${colConfig.corPill}`}
                    >
                      <span className={`size-2 rounded-full ${colConfig.dot}`} />
                      <span className="font-display truncate">{info.label}</span>
                      <span className="ml-1 px-1.5 py-0.2 rounded-full bg-background/80 text-[11px] font-mono tabular-nums shadow-2xs border border-border/40">
                        {itensDaColuna.length}
                      </span>
                    </span>

                    {/* Power-up Limite WIP */}
                    {limitesWip[colStatus] ? (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold ${
                          itensDaColuna.length > limitesWip[colStatus]
                            ? 'bg-destructive/20 text-destructive border border-destructive/40 animate-pulse'
                            : 'bg-background/80 text-muted-foreground border border-border/40'
                        }`}
                        title={`Limite WIP: ${itensDaColuna.length} de máx. ${limitesWip[colStatus]}`}
                      >
                        WIP {itensDaColuna.length}/{limitesWip[colStatus]}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Tip label={limitesWip[colStatus] ? `Alterar limite WIP (${limitesWip[colStatus]})` : 'Definir limite WIP da etapa'}>
                      <button
                        type="button"
                        onClick={() => handleDefinirLimiteWip(colStatus, info.label)}
                        className="p-1 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-background/60 transition-colors"
                        aria-label="Configurar limite WIP"
                      >
                        <SlidersHorizontal className="size-3" />
                      </button>
                    </Tip>
                    <span className="text-[11px] text-muted-foreground/80 font-mono tracking-wider font-semibold">
                      {info.tag}
                    </span>
                  </div>
                </div>

                {/* Nova demanda direto nesta etapa, na cor da coluna (como no Orkestrya) */}
                <button
                  type="button"
                  onClick={() => handleAbrirModalNovo(colStatus)}
                  className={`flex h-8 sm:h-9 w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-background cursor-pointer transition-opacity hover:opacity-90 active:scale-[0.99] ${colConfig.dot}`}
                >
                  <Plus className="size-3.5" aria-hidden /> Nova demanda
                </button>

                {/* Lista de Cards da Coluna */}
                <div className="flex flex-col gap-3">
                  {itensDaColuna.length === 0 && (
                    <div className="grid min-h-24 place-items-center rounded-2xl border border-dashed border-border-strong/60 text-xs text-muted-foreground [background-image:repeating-linear-gradient(135deg,transparent_0_6px,color-mix(in_oklab,var(--border)_55%,transparent)_6px_7px)]">
                      Nenhuma demanda
                    </div>
                  )}
                  {itensDaColuna.map((item) => {
                    const ajustesPendentes = (item.comentarios_revisao || []).filter(
                      (c) => !c.resolvido && c.texto && !c.texto.toLowerCase().includes('aprovad')
                    );
                    const temAjustes = item.status === 'travado' || (item.status === 'revisao_interna' && ajustesPendentes.length > 0);
                    const temAjustesPendentes = ajustesPendentes.length > 0;
                    const foiAprovado =
                      item.status === 'agendamento' ||
                      item.status === 'pronto_publicar' ||
                      item.status === 'publicado' ||
                      (item.historico_atividades || []).some((h) => h.texto?.toLowerCase().includes('aprovad'));
                    const isDragging = draggingItemId === item.id;
                    const isOverItem = draggingOverItemId === item.id;

                    // Formato visual estilizado em tons pastel (estilo Kanban moderno)
                    const formatoPill = {
                      post: {
                        label: (item.arquivos?.length || 0) > 1 ? 'Carrossel' : 'Feed',
                        cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-800/50',
                      },
                      reel: {
                        label: 'Reels',
                        cls: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-400 border-violet-200/70 dark:border-violet-800/50',
                      },
                      story: {
                        label: 'Story',
                        cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200/70 dark:border-amber-800/50',
                      },
                      avulso: {
                        label: 'Avulso',
                        cls: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400 border-sky-200/70 dark:border-sky-800/50',
                      },
                    }[item.tipo] || { label: item.tipo, cls: 'bg-accent text-foreground/80 border-border' };

                    // Progresso da Demanda na Esteira
                    const progresso = calcularProgressoDemanda(item, colStatus);

                    // Data Formatada da Demanda
                    const dataRef = item.data_programada || item.prazo;
                    let dataFormatadaInfo: { texto: string; eHoje: boolean; atrasada: boolean } | null = null;
                    if (dataRef) {
                      const dt = dataLocal(dataRef);
                      if (dt) {
                        const hoje = new Date();
                        const eHoje = dt.toDateString() === hoje.toDateString();
                        const atrasada = dt.getTime() < hoje.getTime() && !item.concluida && colStatus !== 'publicado';
                        const hora = !ehDataSemHora(dataRef)
                          ? ` às ${dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                          : '';
                        const texto = `${dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}${hora}`;
                        dataFormatadaInfo = { texto, eHoje, atrasada };
                      }
                    }

                    // Checklist
                    const checklistTotal = item.checklist?.length || 0;
                    const checklistConcluidos = item.checklist?.filter((c) => c.concluido).length || 0;

                    // Capa / Thumbnail
                    const capaUrl = (item.tipo === 'reel' && item.cover_url) || item.arquivos?.[0]?.url || (item as any).midia_url || null;

                    return (
                      <Card
                        key={item.id}
                        draggable={true}
                        tabIndex={0}
                        role="group"
                        aria-label={`${item.titulo || 'Demanda'} — ${STATUS_LABELS[colStatus]?.label ?? ''}. Enter abre; Alt + setas movem de etapa.`}
                        onClick={() => handleAbrirModalEditar(item)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleAbrirModalEditar(item);
                            return;
                          }
                          if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
                            e.preventDefault();
                            const idx = ETAPAS_PIPELINE.findIndex((et) => et.status === colStatus);
                            const alvo = ETAPAS_PIPELINE[idx + (e.key === 'ArrowRight' ? 1 : -1)];
                            if (alvo) handleMudarStatus(item.id, alvo.status);
                          }
                        }}
                        onDragStart={(e) => {
                          setDraggingItemId(item.id);
                          e.dataTransfer.setData('text/plain', item.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingItemId(null);
                          setDraggingOverItemId(null);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (draggingOverItemId !== item.id) setDraggingOverItemId(item.id);
                        }}
                        onDragLeave={(e) => {
                          e.stopPropagation();
                          if (draggingOverItemId === item.id) setDraggingOverItemId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDraggingOverCol(null);
                          setDraggingItemId(null);
                          setDraggingOverItemId(null);
                          const draggedId = e.dataTransfer.getData('text/plain');
                          if (draggedId) handleMudarStatus(draggedId, colStatus, item.id);
                        }}
                        className={`group p-3.5 rounded-2xl border bg-card shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col gap-2.5 cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          temAjustes
                            ? 'border-destructive/40 bg-destructive/5'
                            : 'border-border/80 hover:border-foreground/25 hover:-translate-y-0.5'
                        } ${isDragging ? 'opacity-40 scale-95' : 'opacity-100'} ${
                          isOverItem ? 'ring-2 ring-primary border-primary bg-primary/10' : ''
                        }`}
                      >
                        {/* Indicador de Drop-target (Acima do Card) */}
                        {isOverItem && (
                          <div className="absolute -top-1.5 left-2 right-2 h-1 bg-primary rounded-full shadow-xs animate-pulse pointer-events-none z-10" />
                        )}

                        {/* Topo do Card: Concluir + Pílula de Formato à Esquerda | Ações Discretas à Direita */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {/* Círculo de Concluir */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleConcluidaCard(item);
                              }}
                              className={`size-4 rounded-full border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                                item.concluida
                                  ? 'bg-success border-success text-success-foreground'
                                  : 'border-muted-foreground/40 hover:border-success hover:bg-success/10'
                              }`}
                              title={item.concluida ? 'Concluída (clique para reabrir)' : 'Marcar como concluída'}
                            >
                              {item.concluida && <Check className="size-2.5 stroke-[3]" />}
                            </button>

                            {/* Pílula de Formato */}
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${formatoPill.cls}`}
                            >
                              {formatoPill.label}
                            </span>

                            {/* Segunda Tag de Categoria (se houver) */}
                            {(item as any).categoria && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400 border border-sky-200/70 dark:border-sky-800/50">
                                {(item as any).categoria}
                              </span>
                            )}

                            {/* Pílula de Prioridade (se alta/urgente/baixa) */}
                            {item.prioridade && item.prioridade !== 'media' && PRIORIDADE_CONFIG[item.prioridade] && (
                              <Tip label={`Prioridade ${PRIORIDADE_CONFIG[item.prioridade].label}`}>
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium border flex items-center gap-1 ${
                                    PRIORIDADE_CONFIG[item.prioridade].bg
                                  } ${PRIORIDADE_CONFIG[item.prioridade].text} ${
                                    PRIORIDADE_CONFIG[item.prioridade].border
                                  }`}
                                >
                                  <span aria-hidden className={`size-1.5 rounded-full ${PRIORIDADE_CONFIG[item.prioridade].dot}`} />
                                  <span>{PRIORIDADE_CONFIG[item.prioridade].label}</span>
                                </span>
                              </Tip>
                            )}

                            {item.pedido_informacao && (
                              <Tip label={`Aguardando cliente: ${item.pedido_informacao}`}>
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-warning-soft text-warning border border-warning-ring">
                                  <span className="size-1.5 rounded-full bg-warning animate-pulse" />
                                  Info
                                </span>
                              </Tip>
                            )}

                            {item.visivel_cliente === false && (
                              <Tip label="Oculta no portal do cliente">
                                <EyeOff className="size-3 text-muted-foreground/60 shrink-0" />
                              </Tip>
                            )}
                          </div>

                          {/* Lado Direito: Ações do Card (Mover Etapa e Opções `···`) */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 shrink-0"
                          >
                            <MoverEtapaMenu
                              etapas={ETAPAS_PIPELINE.map((et) => ({ status: et.status, label: et.label }))}
                              atual={colStatus}
                              onMover={(novo) => handleMudarStatus(item.id, novo)}
                            />

                            <Menu.Root>
                              <Menu.Trigger
                                aria-label="Mais opções"
                                className="grid place-items-center size-6.5 rounded-lg border border-border/80 bg-card/90 text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer transition-colors shadow-2xs"
                              >
                                <MoreHorizontal className="size-3.5" />
                              </Menu.Trigger>
                              <Menu.Portal>
                                <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-[80]">
                                  <Menu.Popup className="min-w-48 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 data-starting-style:opacity-0 data-starting-style:scale-95">
                                    <Menu.Item
                                      onClick={() => handleAbrirModalEditar(item)}
                                      className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer outline-none hover:bg-accent focus:bg-accent"
                                    >
                                      <Edit2 className="size-3.5 text-muted-foreground" />
                                      <span>Editar demanda</span>
                                    </Menu.Item>
                                    <Menu.Item
                                      onClick={() => handleCopiarLinkAprovacao(item.token_aprovacao)}
                                      className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer outline-none hover:bg-accent focus:bg-accent"
                                    >
                                      <Share2 className="size-3.5 text-muted-foreground" />
                                      <span>Copiar link de aprovação</span>
                                    </Menu.Item>
                                    {item.token_aprovacao && (
                                      <Menu.Item
                                        onClick={() => window.open(`/aprovacao/${item.token_aprovacao}`, '_blank')}
                                        className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer outline-none hover:bg-accent focus:bg-accent"
                                      >
                                        <ExternalLink className="size-3.5 text-muted-foreground" />
                                        <span>Ver tela de aprovação</span>
                                      </Menu.Item>
                                    )}
                                    <Menu.Item
                                      onClick={() => handleExcluirDemanda(item)}
                                      className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer outline-none text-destructive hover:bg-destructive/10 focus:bg-destructive/10"
                                    >
                                      <Trash2 className="size-3.5" />
                                      <span>Excluir demanda</span>
                                    </Menu.Item>
                                  </Menu.Popup>
                                </Menu.Positioner>
                              </Menu.Portal>
                            </Menu.Root>
                          </div>
                        </div>

                        {/* Capa da Demanda no Kanban (Proporção real Instagram 4:5 — 1080×1350) */}
                        {capaUrl && (
                          <div
                            className="relative aspect-[4/5] w-full bg-black/60 rounded-xl overflow-hidden border border-border/60 shrink-0"
                            style={{ aspectRatio: '4 / 5' }}
                          >
                            {item.tipo === 'reel' && capaUrl.match(/\.(mp4|mov|webm)/i) ? (
                              <video src={capaUrl} className="absolute inset-0 w-full h-full object-contain" muted />
                            ) : (
                              <img
                                src={capaUrl}
                                alt=""
                                className="absolute inset-0 w-full h-full object-contain group-hover:scale-102 transition-transform duration-300"
                              />
                            )}
                          </div>
                        )}

                        {/* Identificação do Cliente */}
                        <div className="flex items-center min-w-0">
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-accent/60 border border-border/80 text-xs text-foreground max-w-full min-w-0 shadow-2xs">
                            <ClienteAvatar
                              nome={item.cliente?.nome || 'Cliente'}
                              cor={item.cliente?.cor}
                              fotoUrl={item.cliente?.foto_url}
                              tamanho="xs"
                            />
                            <span className="font-semibold text-foreground truncate text-[11px]">
                              {item.cliente?.nome || 'Cliente'}
                            </span>
                          </div>
                        </div>

                        {/* Título da Demanda em Sora */}
                        {item.titulo ? (
                          <h4 className={`text-sm font-semibold font-display leading-snug line-clamp-2 ${item.concluida ? 'line-through text-muted-foreground opacity-75' : 'text-foreground'}`}>
                            {item.titulo}
                          </h4>
                        ) : (
                          <h4 className="text-sm font-medium italic text-muted-foreground">
                            Demanda sem título
                          </h4>
                        )}

                        {(item.etiquetas_ids ?? []).length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {(item.etiquetas_ids ?? []).map((eid) => {
                              const et = etiquetasPorId.get(eid);
                              return et ? (
                                <span key={eid} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${corDaEtiqueta(et.cor).chip}`}>
                                  {et.nome}
                                </span>
                              ) : null;
                            })}
                          </div>
                        )}

                        {/* Preview de Briefing / Nota */}
                        {item.briefing && item.briefing.trim().length > 0 && (
                          <div className="text-xs text-muted-foreground/90 line-clamp-1 bg-accent/40 rounded-lg px-2.5 py-1 border border-border/50 font-normal">
                            <span className="font-semibold text-foreground/70 not-italic mr-1.5">Nota:</span>
                            <span>{item.briefing}</span>
                          </div>
                        )}

                        {/* Data Programada da Demanda (Empilhada em Linha Dedicada com Respiro) */}
                        {dataFormatadaInfo && (
                          <div className="flex items-center">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-mono tabular-nums ${
                                dataFormatadaInfo.atrasada
                                  ? 'bg-destructive/10 text-destructive border-destructive/25 font-bold'
                                  : dataFormatadaInfo.eHoje
                                  ? 'bg-primary/10 text-primary border-primary/25 font-bold'
                                  : 'bg-accent/50 text-muted-foreground border-border/70 font-medium'
                              }`}
                              title={dataFormatadaInfo.atrasada ? 'Prazo em atraso' : dataFormatadaInfo.eHoje ? 'Programado para hoje' : 'Data de publicação / prazo'}
                            >
                              <Calendar className="size-3 text-primary shrink-0" />
                              <span>{dataFormatadaInfo.texto}</span>
                            </span>
                          </div>
                        )}

                        {/* Barra de Progresso Visual da Demanda (Inspirada no Kanban da Referência) */}
                        <div className="flex flex-col gap-1 pt-0.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground font-semibold text-[11px] tracking-wide">
                              Progress
                            </span>
                            <span className="text-[11px] font-mono font-bold text-foreground tabular-nums">
                              {progresso.pct}%
                              {checklistTotal > 0 && (
                                <span className="text-muted-foreground font-normal ml-1">
                                  ({checklistConcluidos}/{checklistTotal})
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-accent/70 dark:bg-accent/40 rounded-full overflow-hidden border border-border/40">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${progresso.corBarra}`}
                              style={{ width: `${progresso.pct}%` }}
                            />
                          </div>
                        </div>

                        {/* Status Contextual: Ajustes Pendentes */}
                        {temAjustesPendentes && (
                          <div className="px-2.5 py-1 rounded-xl bg-destructive/10 border border-destructive/25 flex items-center justify-between gap-1.5 text-xs text-destructive font-medium">
                            <span className="flex items-center gap-1.5 truncate">
                              <AlertCircle className="size-3.5 shrink-0" />
                              <span className="truncate">{ajustesPendentes.length} {ajustesPendentes.length === 1 ? 'ajuste solicitado' : 'ajustes solicitados'}</span>
                            </span>
                          </div>
                        )}

                        {/* Status Contextual: Aguardando Aprovação do Cliente (Ações Diretas) */}
                        {item.status === 'revisao_cliente' && (
                          <div className="p-2.5 rounded-xl bg-brand-soft border border-brand-ring flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 text-brand-text font-semibold min-w-0">
                              <span className="size-1.5 rounded-full bg-brand-solid animate-pulse shrink-0" />
                              <span className="truncate">Aguardando aprovação</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopiarLinkAprovacao(item.token_aprovacao);
                                }}
                                className="px-2 py-0.5 rounded-md bg-card/90 border border-brand-ring/60 hover:bg-card text-brand-text font-medium text-[11px] cursor-pointer transition-colors"
                              >
                                Copiar link
                              </button>
                              {item.token_aprovacao && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    window.open(`/aprovacao/${item.token_aprovacao}`, '_blank');
                                  }}
                                  className="text-brand-text hover:underline font-medium text-[11px] cursor-pointer"
                                >
                                  Ver tela
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Rodapé do Card: Avatares à esquerda, Ações Rápidas (Copiar Link + Comentários) à direita */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70 mt-auto">
                          {/* Avatares dos Responsáveis */}
                          <div className="flex items-center gap-1.5 min-w-0">
                            <AvatarGroup pessoas={pessoasResponsaveis(item)} size="xs" max={3} />
                            {item.responsavel && (
                              <span className="text-[11px] font-medium text-muted-foreground truncate hidden sm:inline max-w-[80px]">
                                {item.responsavel.nome.split(' ')[0]}
                              </span>
                            )}
                          </div>

                          {/* Ações Rápidas no Rodapé: Copiar Link de Aprovação, Comentários e Anexos */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1.5 shrink-0"
                          >
                            {/* Atalho de Copiar Link de Aprovação */}
                            <Tip label="Copiar link de aprovação">
                              <button
                                type="button"
                                onClick={() => handleCopiarLinkAprovacao(item.token_aprovacao)}
                                className="size-7 rounded-lg border border-border/70 bg-accent/40 hover:bg-accent hover:text-foreground text-muted-foreground flex items-center justify-center transition-ui cursor-pointer shadow-2xs"
                                aria-label="Copiar link de aprovação"
                              >
                                <Link2 className="size-3.5" />
                              </button>
                            </Tip>

                            {/* Comentários */}
                            <Tip label={`${item.comentarios_revisao?.length || 0} comentários`}>
                              <button
                                type="button"
                                onClick={() => handleAbrirModalEditar(item)}
                                className={`h-7 px-2 rounded-lg border border-border/70 bg-accent/40 hover:bg-accent text-xs font-mono font-semibold flex items-center gap-1 transition-ui cursor-pointer shadow-2xs ${
                                  temAjustesPendentes ? 'text-destructive border-destructive/30 bg-destructive/10' : 'text-muted-foreground hover:text-foreground'
                                }`}
                                aria-label="Abrir comentários da demanda"
                              >
                                <MessageSquare className="size-3.5" />
                                <span className="tabular-nums">{item.comentarios_revisao?.length || 0}</span>
                              </button>
                            </Tip>

                            {/* Anexos */}
                            {item.arquivos?.length > 0 && (
                              <Tip label={`${item.arquivos.length} ${item.tipo === 'reel' ? 'vídeo' : 'mídias'}`}>
                                <span className="h-7 px-1.5 rounded-lg border border-border/50 bg-accent/20 text-muted-foreground flex items-center gap-0.5 text-xs font-mono tabular-nums">
                                  <Paperclip className="size-3" />
                                  <span>{item.arquivos.length}</span>
                                </span>
                              </Tip>
                            )}
                          </div>
                        </div>

                        {/* Botão de Ação Rápida no Rodapé (quando aplicável) - Empilhado com Respiro Limpo */}
                        {(() => {
                          const isPublicado = colStatus === 'publicado' || item.status === 'publicado';
                          const isAgendadoCol = colStatus === 'agendamento' || item.status === 'agendamento' || item.status === 'pronto_publicar';
                          const isAgendadoComData = isAgendadoCol && Boolean(item.scheduled_post_id || item.data_programada);

                          if (isPublicado) {
                            return (
                              <div className="pt-2 border-t border-border/50 flex items-center justify-center">
                                <span className="w-full text-center inline-flex items-center justify-center gap-1.5 text-xs font-bold py-1.5 rounded-xl bg-success-soft text-success border border-success-ring">
                                  <CheckCircle2 className="size-3.5" />
                                  <span>Publicado</span>
                                </span>
                              </div>
                            );
                          }

                          if (isAgendadoCol) {
                            return (
                              <div className="pt-2 border-t border-border/50">
                                <Tip label={isAgendadoComData ? 'Ver ou reagendar' : 'Levar para Agendamento do Instagram'}>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleLevarParaAgendamento(item);
                                    }}
                                    className={`w-full text-xs font-semibold px-2.5 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-ui cursor-pointer shadow-2xs ${
                                      isAgendadoComData
                                        ? 'bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30'
                                        : 'bg-primary hover:bg-primary/90 text-primary-foreground border border-primary/40'
                                    }`}
                                  >
                                    <Sparkles className="size-3.5" />
                                    <span>{isAgendadoComData ? 'Reagendar' : 'Agendar post'}</span>
                                  </button>
                                </Tip>
                              </div>
                            );
                          }

                          const isEnviandoEsteItem = enviandoAprovacaoId === item.id;
                          const reenviar = item.status === 'revisao_cliente';

                          // Se estiver em revisão ou etapa de criação, permite disparar aprovação
                          if (item.status === 'revisao_interna' || item.status === 'revisao_cliente' || item.status === 'criacao_arte') {
                            return (
                              <div className="pt-2 border-t border-border/50">
                                <Tip
                                  label={
                                    reenviar
                                      ? 'Reenviar mensagem e link de aprovação no WhatsApp do cliente'
                                      : 'Enviar demanda para aprovação no WhatsApp do cliente'
                                  }
                                >
                                  <button
                                    type="button"
                                    disabled={isEnviandoEsteItem}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleEnviarParaAprovacao(item, reenviar);
                                    }}
                                    className={`w-full text-xs font-semibold px-2.5 py-2 rounded-xl flex items-center justify-center gap-1.5 border transition-ui cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs ${
                                      reenviar
                                        ? 'bg-brand-soft hover:bg-brand-soft/80 text-brand-text border-brand-ring'
                                        : 'bg-lime hover:bg-lime/90 text-lime-foreground font-bold border-foreground/15 active:scale-[0.98]'
                                    }`}
                                  >
                                    {isEnviandoEsteItem ? (
                                      <Loader2 className="size-3.5 animate-spin" />
                                    ) : (
                                      <Send className="size-3.5" />
                                    )}
                                    <span>{isEnviandoEsteItem ? 'Enviando...' : reenviar ? 'Reenviar WhatsApp' : 'Enviar para Aprovação'}</span>
                                  </button>
                                </Tip>
                              </div>
                            );
                          }

                          return null;
                        })()}
                      </Card>
                    );
                  })}
                </div>

                {itensDaColuna.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleAbrirModalNovo(colStatus)}
                    className="flex h-8 sm:h-9 w-full items-center justify-center gap-1.5 rounded-full border border-dashed border-border-strong/70 text-xs font-medium text-muted-foreground cursor-pointer transition-colors hover:bg-card/60 hover:text-foreground"
                  >
                    <Plus className="size-3.5" aria-hidden /> Nova demanda
                  </button>
                )}
              </div>
            );
          })}
        </ScrollShadow>
        </>
      ) : (
        /* Visualização em Lista */
        <Card padding="lg" className="rounded-2xl">
          <DataTable
            rows={itemsFiltrados}
            getRowId={(item) => item.id}
            onRowClick={handleAbrirModalEditar}
            empty={<EmptyState size="compact" icon={Search} title="Nenhuma demanda aqui" description="Nenhuma demanda bate com o cliente ou o filtro escolhido." />}
            columns={[
              {
                id: 'demanda',
                header: 'Demanda',
                mobile: 'primary',
                cell: (item) => (
                  <div className="flex items-center gap-2.5 min-w-0 sm:min-w-[220px]">
                    <ClienteAvatar nome={item.cliente?.nome || 'Cliente'} cor={item.cliente?.cor} tamanho="sm" />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAbrirModalEditar(item);
                        }}
                        className="font-semibold text-foreground truncate block max-w-[280px] text-left hover:underline cursor-pointer"
                      >
                        {item.titulo || 'Sem título'}
                      </button>
                      <span className="text-xs text-muted-foreground truncate block">
                        {item.cliente?.nome} · {item.tipo}
                      </span>
                    </div>
                  </div>
                ),
              },
              {
                id: 'status',
                header: 'Etapa',
                cell: (item) => <Badge variant={STATUS_LABELS[item.status].variant}>{STATUS_LABELS[item.status].label}</Badge>,
              },
              {
                id: 'responsavel',
                header: 'Responsável',
                cell: (item) =>
                  item.responsavel?.nome ? (
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <AvatarGroup pessoas={pessoasResponsaveis(item)} size="xs" max={3} />
                      <span className="truncate max-w-[180px]">{pessoasResponsaveis(item).map((p) => p.nome).join(', ')}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              {
                id: 'midia',
                header: 'Mídia',
                align: 'right',
                className: 'text-muted-foreground tabular-nums whitespace-nowrap',
                cell: (item) => {
                  const n = item.arquivos?.length || 0;
                  return n === 0 ? '—' : `${n} arquivo${n !== 1 ? 's' : ''}`;
                },
              },
              {
                id: 'proximo',
                header: 'Próximo passo',
                mobileLabel: 'Próximo',
                cell: (item) => (
                  <ProximoPassoLista
                    item={item}
                    onAgendar={handleLevarParaAgendamento}
                    onAprovacao={(it, reenviar) => handleEnviarParaAprovacao(it, reenviar)}
                    enviandoId={enviandoAprovacaoId}
                  />
                ),
              },
            ]}
            actions={(item) => (
              <IconButton label="Copiar link de aprovação" onClick={() => handleCopiarLinkAprovacao(item.token_aprovacao)}>
                <Share2 />
              </IconButton>
            )}
          />
        </Card>
      )}

      {/* 3. Modal da demanda: o mesmo formulário cria e edita */}
      <DemandaSheet
        key={demanda.chave}
        aberto={demanda.aberto}
        modo={demanda.modo}
        item={demanda.item}
        clienteInicialId={demanda.clienteInicialId}
        statusInicial={demanda.statusInicial}
        responsavelInicialId={membros[0]?.id}
        clientes={clientes}
        membros={membros}
        showToast={showToast}
        onFechar={fecharDemanda}
        onSalvo={(salvo, criado) => {
          setItems((prev) => (criado ? [salvo, ...prev] : prev.map((i) => (i.id === salvo.id ? salvo : i))));
          fecharDemanda();
        }}
        onExcluido={(id) => {
          setItems((prev) => prev.filter((i) => i.id !== id));
          fecharDemanda();
        }}
        onItemAtualizado={(atualizado) => {
          setItems((prev) => prev.map((i) => (i.id === atualizado.id ? atualizado : i)));
          setDemanda((d) => (d.item?.id === atualizado.id ? { ...d, item: atualizado } : d));
        }}
        onCopiarLinkAprovacao={handleCopiarLinkAprovacao}
        onLevarParaAgendamento={onIrParaAgendamento ? handleLevarParaAgendamento : undefined}
      />

      {/* 4. Modal Duplicar Mês de Conteúdo */}
      <DuplicarMesSheet
        open={modalDuplicarAberto}
        onClose={() => setModalDuplicarAberto(false)}
        clientes={clientes}
        duplicarClienteId={duplicarClienteId}
        setDuplicarClienteId={setDuplicarClienteId}
        duplicarMesOrigem={duplicarMesOrigem}
        setDuplicarMesOrigem={setDuplicarMesOrigem}
        duplicarMesDestino={duplicarMesDestino}
        setDuplicarMesDestino={setDuplicarMesDestino}
        duplicando={duplicando}
        onSubmit={handleDuplicarMes}
      />

      {/* 5. Modal de Envio para Aprovação (WhatsApp Web Seguro) */}
      <AprovacaoWhatsappSheet
        open={modalAprovacaoAberto}
        onClose={() => setModalAprovacaoAberto(false)}
        item={itemParaAprovacao}
        setItem={setItemParaAprovacao}
        setItems={setItems}
        telefone={telefoneAprovacaoCustom}
        setTelefone={setTelefoneAprovacaoCustom}
        uploading={uploadingAprovacao}
        setUploading={setUploadingAprovacao}
        onUploadArquivos={handleUploadArquivos}
        onCopiarLink={handleCopiarLinkAprovacao}
        showToast={showToast}
      />

      {/* 6. Modal de Prestação de Contas & Comprovante de Entregas Mensais */}
      {clienteAtivo && (
        <EsteiraPrestacaoContasModal
          aberto={modalPrestacaoContasAberto}
          onFechar={() => setModalPrestacaoContasAberto(false)}
          cliente={clienteAtivo}
          mesSelecionado={mesSelecionado === 'all' ? new Date().toISOString().slice(0, 7) : mesSelecionado}
          itensDoMes={itensDoMes}
          showToast={showToast}
        />
      )}

      {/* 7. Modal Rápido de Edição de Meta Contratual do Cliente */}
      {editandoMetaCliente && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <span className="text-xs text-primary font-semibold uppercase tracking-wider">Meta Contratual</span>
                <h4 className="text-sm font-bold text-foreground mt-0.5">{editandoMetaCliente.nome}</h4>
              </div>
              <button
                type="button"
                onClick={() => setEditandoMetaCliente(null)}
                className="text-muted-foreground hover:text-foreground text-sm p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSalvarMetaCliente} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1 text-xs font-semibold text-foreground">
                Posts por mês (Feed / Carrossel):
                <Input
                  type="number"
                  min={0}
                  max={500}
                  value={editandoMetaCliente.posts_mes}
                  onChange={(e) =>
                    setEditandoMetaCliente((prev) =>
                      prev ? { ...prev, posts_mes: parseInt(e.target.value, 10) || 0 } : null
                    )
                  }
                  className="h-10 text-sm font-mono"
                  placeholder="Ex: 12"
                  autoFocus
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-foreground">
                Reels por mês:
                <Input
                  type="number"
                  min={0}
                  max={500}
                  value={editandoMetaCliente.reels_mes}
                  onChange={(e) =>
                    setEditandoMetaCliente((prev) =>
                      prev ? { ...prev, reels_mes: parseInt(e.target.value, 10) || 0 } : null
                    )
                  }
                  className="h-10 text-sm font-mono"
                  placeholder="Ex: 4"
                />
              </label>

              <div className="flex items-center justify-between pt-2 text-xs font-mono text-muted-foreground">
                <span>Total combinado:</span>
                <span className="font-bold text-primary">
                  {(editandoMetaCliente.posts_mes || 0) + (editandoMetaCliente.reels_mes || 0)} postagens/mês
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border mt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditandoMetaCliente(null)}
                  className="rounded-xl text-xs h-9"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={salvandoMeta}
                  className="rounded-xl text-xs h-9 font-bold bg-primary text-primary-foreground"
                >
                  {salvandoMeta ? 'Salvando...' : 'Salvar Meta'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/** Botão do próximo passo da demanda na lista: aprovação, agendamento ou selo de publicado. */
function ProximoPassoLista({
  item,
  onAgendar,
  onAprovacao,
  enviandoId,
}: {
  item: ConteudoItem;
  onAgendar: (item: ConteudoItem) => void;
  onAprovacao: (item: ConteudoItem, reenviar?: boolean) => void;
  enviandoId?: string | null;
}) {
  const parar = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  if (item.status === 'publicado') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="w-3 h-3" />
        Publicado
      </Badge>
    );
  }

  if (item.status === 'agendamento' || item.status === 'pronto_publicar') {
    const temData = Boolean(item.scheduled_post_id || item.data_programada);
    return (
      <Tip label={temData ? 'Ver ou reagendar a publicação' : 'Levar a demanda aprovada para o Agendamento'}>
        <Button size="sm" variant={temData ? 'secondary' : 'primary'} onClick={parar(() => onAgendar(item))} className="whitespace-nowrap">
          {temData ? <Calendar className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
          {temData ? 'Agendado' : 'Agendar'}
        </Button>
      </Tip>
    );
  }

  const reenviar = item.status === 'revisao_cliente';
  const carregando = enviandoId === item.id;
  return (
    <Tip label={reenviar ? 'Reenviar a mensagem e o link de aprovação no WhatsApp' : 'Enviar demanda para aprovação no WhatsApp'}>
      <Button
        size="sm"
        disabled={carregando}
        variant={reenviar ? 'secondary' : 'lime'}
        onClick={parar(() => onAprovacao(item, reenviar))}
        className="whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {carregando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        {carregando ? 'Enviando...' : reenviar ? 'Reenviar' : 'Aprovação'}
      </Button>
    </Tip>
  );
}
