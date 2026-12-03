'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { FilterBar, type FiltroSelect } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { Tip } from '@/components/ui/tooltip';
import { HeroGradientPanel } from '@/components/ui/hero-gradient-panel';
import { ClienteAvatar } from '@/components/cliente-avatar';
import CrmKanban from './crm-kanban';
import CrmTabela from './crm-tabela';
import CrmDealDrawer from './crm-deal-drawer';
import CrmNovoNegocioModal from './crm-novo-negocio-modal';
import CrmPipelineModal from './crm-pipeline-modal';
import CrmAiConfigModal from './crm-ai-config-modal';
import { formatarMoeda, calcularDiasSemContato, calcularTierScore } from '@/lib/crm';
import type { CrmPipeline, CrmEstagio, CrmNegocio, CrmMetricas, CrmStatus } from '@/types/crm';
import type { Cliente } from '@/lib/clientes';
import {
  Target,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Columns3,
  Table as TableIcon,
  TrendingUp,
  CheckCircle2,
  DollarSign,
  AlertTriangle,
  Building2,
  User,
  Layers,
  Settings,
  Edit3,
  Bot,
  Sparkles,
} from 'lucide-react';

interface CrmTabProps {
  showToast?: (message: string, type: 'success' | 'error') => void;
  clienteSelecionado?: string | null;
}

export default function CrmTab({
  showToast = (msg) => console.log(msg),
  clienteSelecionado: clienteInicialId = null,
}: CrmTabProps) {
  // Contexto: null = Agência GENS, string = id do cliente
  const [contextoClienteId, setContextoClienteId] = useState<string | null>(clienteInicialId);

  // Dados
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [membros, setMembros] = useState<{ id: string; nome: string }[]>([]);
  const [pipelines, setPipelines] = useState<CrmPipeline[]>([]);
  const [pipelineAtivoId, setPipelineAtivoId] = useState<string | null>(null);
  const [negocios, setNegocios] = useState<CrmNegocio[]>([]);
  const [metricas, setMetricas] = useState<CrmMetricas | null>(null);

  // Filtros & Visualização
  const [viewMode, setViewMode] = useState<'kanban' | 'tabela'>('kanban');
  const [busca, setBusca] = useState('');
  const [filtroResponsavel, setFiltroResponsavel] = useState('todos');
  const [filtroStatus, setFiltroStatus] = useState<'aberto' | 'todos' | 'ganho' | 'perdido'>('aberto');
  const [filtroOrigem, setFiltroOrigem] = useState<string>('todos');
  const [filtroTier, setFiltroTier] = useState<string>('todos');
  const [filtroCidade, setFiltroCidade] = useState<string>('todos');
  const [filtroNicho, setFiltroNicho] = useState<string>('todos');

  // Estados de Loading & Modais
  const [loading, setLoading] = useState(true);
  const [recarregando, setRecarregando] = useState(false);
  const [dealDrawerId, setDealDrawerId] = useState<string | null>(null);
  const [showNovoModal, setShowNovoModal] = useState(false);
  const [novoModalEstagioId, setNovoModalEstagioId] = useState<string | null>(null);
  const [showPipelineModal, setShowPipelineModal] = useState(false);
  const [pipelineParaEditar, setPipelineParaEditar] = useState<CrmPipeline | null>(null);
  const [showAiModal, setShowAiModal] = useState(false);

  // Perfil do usuário (admin/membro vs cliente/secretária) & Toggle rápido de IA
  const [usuarioPapel, setUsuarioPapel] = useState<'admin' | 'membro' | 'cliente' | null>(null);
  const [aiAtivo, setAiAtivo] = useState(false);
  const [alternandoAi, setAlternandoAi] = useState(false);

  // Metas Comerciais do Mês
  const [metaNovosClientes, setMetaNovosClientes] = useState(5);
  const [metaReceita, setMetaReceita] = useState(15000);
  const [modalMetaAberto, setModalMetaAberto] = useState(false);
  const [formMetaClientes, setFormMetaClientes] = useState(5);
  const [formMetaReceita, setFormMetaReceita] = useState(15000);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const salvo = localStorage.getItem('gensbot_crm_metas');
      if (salvo) {
        try {
          const parsed = JSON.parse(salvo);
          if (parsed.clientes) setMetaNovosClientes(parsed.clientes);
          if (parsed.receita) setMetaReceita(parsed.receita);
        } catch {}
      }
    }
  }, []);

  const salvarMetas = (novosClientes: number, novaReceita: number) => {
    setMetaNovosClientes(novosClientes);
    setMetaReceita(novaReceita);
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        'gensbot_crm_metas',
        JSON.stringify({ clientes: novosClientes, receita: novaReceita })
      );
    }
    setModalMetaAberto(false);
    showToast('Metas comerciais atualizadas com sucesso!', 'success');
  };

  // Sincroniza cliente inicial se passado externamente
  useEffect(() => {
    if (clienteInicialId !== undefined) {
      setContextoClienteId(clienteInicialId);
    }
  }, [clienteInicialId]);

  // Carrega lista de clientes, membros e perfil do usuário logado
  useEffect(() => {
    async function carregarDependencias() {
      try {
        const [resClientes, resEquipe, resMe] = await Promise.all([
          fetch('/api/clientes').then((r) => (r.ok ? r.json() : { clientes: [] })),
          fetch('/api/equipe').then((r) => (r.ok ? r.json() : { membros: [] })),
          fetch('/api/membros/me').then((r) => (r.ok ? r.json() : null)),
        ]);

        if (Array.isArray(resClientes.clientes)) {
          setClientes(resClientes.clientes);
        }
        if (Array.isArray(resEquipe.membros)) {
          setMembros(resEquipe.membros.map((m: { id: string; nome: string }) => ({ id: m.id, nome: m.nome })));
        }
        if (resMe?.membro?.papel) {
          setUsuarioPapel(resMe.membro.papel);
        }
      } catch (err) {
        console.error('Erro ao carregar clientes/equipe/me:', err);
      }
    }
    carregarDependencias();
  }, []);

  // Carrega status da IA para o contexto selecionado
  const carregarStatusAi = useCallback(async () => {
    try {
      const url = contextoClienteId
        ? `/api/crm/ai/config?cliente_id=${encodeURIComponent(contextoClienteId)}`
        : '/api/crm/ai/config';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setAiAtivo(Boolean(data?.ativo));
      }
    } catch (err) {
      console.error('Erro ao carregar status da IA:', err);
    }
  }, [contextoClienteId]);

  useEffect(() => {
    carregarStatusAi();
  }, [carregarStatusAi]);

  // Alterna rapidamente o status da IA
  const handleAlternarAi = async () => {
    setAlternandoAi(true);
    const novoStatus = !aiAtivo;
    setAiAtivo(novoStatus); // Otimista

    try {
      const res = await fetch('/api/crm/ai/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_id: contextoClienteId,
          ativo: novoStatus,
        }),
      });

      if (!res.ok) throw new Error('Falha ao alternar status da IA.');
      const data = await res.json();
      setAiAtivo(Boolean(data.ativo));
      showToast(
        novoStatus ? 'Atendimento por IA ativado com sucesso!' : 'Atendimento por IA pausado.',
        'success'
      );
    } catch (err) {
      setAiAtivo(!novoStatus); // Reverte
      showToast('Erro ao alternar status da IA.', 'error');
    } finally {
      setAlternandoAi(false);
    }
  };

  // Carrega pipelines do contexto selecionado (Agência ou Cliente)
  const carregarPipelines = useCallback(async () => {
    try {
      const url = contextoClienteId
        ? `/api/crm/pipelines?cliente_id=${encodeURIComponent(contextoClienteId)}`
        : '/api/crm/pipelines';

      const res = await fetch(url);
      const data = await res.json();
      const listaPipelines: CrmPipeline[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.pipelines)
        ? data.pipelines
        : [];

      if (res.ok && listaPipelines.length > 0) {
        setPipelines(listaPipelines);
        // Mantém o ativo se ainda existir na lista, senão escolhe o padrão ou o primeiro
        setPipelineAtivoId((prevId) => {
          if (prevId && listaPipelines.some((p) => p.id === prevId)) return prevId;
          const padrao = listaPipelines.find((p) => p.padrao) || listaPipelines[0];
          return padrao.id;
        });
      } else {
        setPipelines([]);
        setPipelineAtivoId(null);
      }
    } catch (err) {
      console.error('Erro ao carregar pipelines:', err);
      showToast('Erro ao carregar funis de vendas.', 'error');
    }
  }, [contextoClienteId, showToast]);

  useEffect(() => {
    carregarPipelines();
  }, [carregarPipelines]);

  // Carrega negócios e métricas do pipeline ativo
  const carregarNegocios = useCallback(async (isSilent = false) => {
    if (!pipelineAtivoId) {
      setNegocios([]);
      setMetricas(null);
      setLoading(false);
      return;
    }

    if (!isSilent) setLoading(true);
    else setRecarregando(true);

    try {
      const params = new URLSearchParams({
        pipeline_id: pipelineAtivoId,
      });

      if (contextoClienteId) {
        params.set('cliente_id', contextoClienteId);
      }

      if (filtroStatus !== 'todos') {
        params.set('status', filtroStatus);
      }

      const [resNegocios, resMetricas] = await Promise.all([
        fetch(`/api/crm/negocios?${params.toString()}`).then((r) => r.json()),
        fetch(`/api/crm/metricas?pipeline_id=${pipelineAtivoId}${contextoClienteId ? `&cliente_id=${contextoClienteId}` : ''}`).then((r) => r.json()),
      ]);

      const listaNegocios = Array.isArray(resNegocios)
        ? resNegocios
        : Array.isArray(resNegocios?.negocios)
        ? resNegocios.negocios
        : [];
      setNegocios(listaNegocios);

      if (resMetricas?.totalNegocios !== undefined) {
        setMetricas(resMetricas);
      } else if (resMetricas?.metricas) {
        setMetricas(resMetricas.metricas);
      } else {
        setMetricas(null);
      }
    } catch (err) {
      console.error('Erro ao carregar negócios:', err);
      showToast('Erro ao atualizar oportunidades.', 'error');
    } finally {
      setLoading(false);
      setRecarregando(false);
    }
  }, [pipelineAtivoId, contextoClienteId, filtroStatus, showToast]);

  useEffect(() => {
    carregarNegocios();
  }, [carregarNegocios]);

  // Pipeline ativo e seus estágios
  const pipelineAtivo = useMemo(() => {
    return pipelines.find((p) => p.id === pipelineAtivoId) || null;
  }, [pipelines, pipelineAtivoId]);

  const estagios = useMemo(() => {
    if (!pipelineAtivo?.estagios) return [];
    return [...pipelineAtivo.estagios].sort((a, b) => a.ordem - b.ordem);
  }, [pipelineAtivo]);

  // Cidades e Nichos presentes para filtros dinâmicos
  const cidadesDisponiveis = useMemo(() => {
    const set = new Set<string>();
    negocios.forEach((n) => {
      if (n.cidade?.trim()) set.add(n.cidade.trim());
    });
    return Array.from(set).sort();
  }, [negocios]);

  const nichosDisponiveis = useMemo(() => {
    const set = new Set<string>();
    negocios.forEach((n) => {
      if (n.nicho?.trim()) set.add(n.nicho.trim());
    });
    return Array.from(set).sort();
  }, [negocios]);

  // Negócios filtrados por texto, responsável, origem, tier, cidade e nicho
  const negociosFiltrados = useMemo(() => {
    return negocios.filter((neg) => {
      // Filtro de busca
      if (busca.trim()) {
        const termo = busca.toLowerCase();
        const matchTitulo = neg.titulo?.toLowerCase().includes(termo);
        const matchContato = neg.nome_contato?.toLowerCase().includes(termo);
        const matchEmpresa = neg.empresa?.toLowerCase().includes(termo);
        const matchEmail = neg.email?.toLowerCase().includes(termo);
        const matchCidade = neg.cidade?.toLowerCase().includes(termo);
        const matchNicho = neg.nicho?.toLowerCase().includes(termo);
        const matchDor = neg.dor_principal?.toLowerCase().includes(termo);
        if (
          !matchTitulo &&
          !matchContato &&
          !matchEmpresa &&
          !matchEmail &&
          !matchCidade &&
          !matchNicho &&
          !matchDor
        ) {
          return false;
        }
      }

      // Filtro de responsável
      if (filtroResponsavel !== 'todos') {
        if (filtroResponsavel === 'sem_responsavel' && neg.responsavel_id) return false;
        if (filtroResponsavel !== 'sem_responsavel' && neg.responsavel_id !== filtroResponsavel) return false;
      }

      // Filtro de origem
      if (filtroOrigem !== 'todos' && neg.origem !== filtroOrigem) {
        return false;
      }

      // Filtro de Tier ICP
      if (filtroTier !== 'todos') {
        const tier = calcularTierScore(neg.score_qualificacao)?.tier;
        if (tier !== filtroTier) return false;
      }

      // Filtro de Cidade
      if (filtroCidade !== 'todos' && neg.cidade !== filtroCidade) {
        return false;
      }

      // Filtro de Nicho
      if (filtroNicho !== 'todos' && neg.nicho !== filtroNicho) {
        return false;
      }

      return true;
    });
  }, [negocios, busca, filtroResponsavel, filtroOrigem, filtroTier, filtroCidade, filtroNicho]);

  // Mover negócio no Kanban (Drag & Drop)
  const handleMoverNegocio = async (
    negocioId: string,
    novoEstagioId: string,
    targetNegocioId?: string | null
  ) => {
    // Atualização otimista imediata na UI
    const negocioOriginal = negocios.find((n) => n.id === negocioId);
    if (!negocioOriginal) return;

    const estagioDestino = estagios.find((e) => e.id === novoEstagioId);
    let novoStatus: CrmStatus = negocioOriginal.status;
    if (estagioDestino?.tipo_conclusao === 'ganho') novoStatus = 'ganho';
    else if (estagioDestino?.tipo_conclusao === 'perdido') novoStatus = 'perdido';
    else if (negocioOriginal.status !== 'aberto') novoStatus = 'aberto';

    const negociosAtualizados = negocios.map((n) =>
      n.id === negocioId
        ? {
            ...n,
            estagio_id: novoEstagioId,
            status: novoStatus,
            atualizado_em: new Date().toISOString(),
          }
        : n
    );
    setNegocios(negociosAtualizados);

    try {
      const res = await fetch(`/api/crm/negocios/${negocioId}/mover`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estagio_id: novoEstagioId,
          target_negocio_id: targetNegocioId || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Falha ao mover negócio');
      }

      if (novoStatus === 'ganho' && negocioOriginal.status !== 'ganho') {
        showToast(`🎉 Negócio "${negocioOriginal.titulo}" ganho! Contabilizado na meta mensal da agência.`, 'success');
      }

      // Recarrega silenciosamente métricas e ordem consolidada
      carregarNegocios(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao mover negócio', 'error');
      // Rollback se falhar
      carregarNegocios(true);
    }
  };

  const clienteAtual = useMemo(() => {
    if (!contextoClienteId) return null;
    return clientes.find((c) => c.id === contextoClienteId) || null;
  }, [clientes, contextoClienteId]);

  const totalEstagnados = useMemo(() => {
    return negocios.filter((n) => n.status === 'aberto' && calcularDiasSemContato(n.ultimo_contato_em) >= 7).length;
  }, [negocios]);

  const dadosMetas = useMemo(() => {
    const agora = new Date();
    const anoAtual = agora.getFullYear();
    const mesAtual = agora.getMonth();

    const negociosGanhosNoMes = negocios.filter((n) => {
      if (n.status !== 'ganho') return false;
      const dataConc = n.data_conclusao ? new Date(n.data_conclusao) : new Date(n.atualizado_em);
      return dataConc.getFullYear() === anoAtual && dataConc.getMonth() === mesAtual;
    });

    const totalGanhosMes = negociosGanhosNoMes.length;
    const valorGanhosMes = negociosGanhosNoMes.reduce((acc, n) => acc + (Number(n.valor) || 0), 0);

    const pctClientes = Math.min(100, Math.round((totalGanhosMes / (metaNovosClientes || 1)) * 100));
    const pctReceita = Math.min(100, Math.round((valorGanhosMes / (metaReceita || 1)) * 100));

    return {
      totalGanhosMes,
      valorGanhosMes,
      pctClientes,
      pctReceita,
      metaBatida: totalGanhosMes >= metaNovosClientes && valorGanhosMes >= metaReceita,
    };
  }, [negocios, metaNovosClientes, metaReceita]);

  const filtrosCrm: FiltroSelect[] = useMemo(() => [
    {
      id: 'status',
      rotulo: 'Status',
      valor: filtroStatus,
      onChange: (v) => setFiltroStatus(v as any),
      padrao: 'aberto',
      opcoes: [
        { valor: 'aberto', rotulo: 'Em Aberto' },
        { valor: 'todos', rotulo: 'Todos os Status' },
        { valor: 'ganho', rotulo: 'Ganhos' },
        { valor: 'perdido', rotulo: 'Perdidos' },
      ],
    },
    {
      id: 'tier',
      rotulo: 'Qualificação ICP',
      valor: filtroTier,
      onChange: (v) => setFiltroTier(v),
      padrao: 'todos',
      opcoes: [
        { valor: 'todos', rotulo: 'Todos os Tiers' },
        { valor: 'A', rotulo: '🔥 Tier A: Quente (8-10)' },
        { valor: 'B', rotulo: '⚡ Tier B: Morno (5-7.9)' },
        { valor: 'C', rotulo: '❄️ Tier C: Frio (0-4.9)' },
      ],
    },
    {
      id: 'cidade',
      rotulo: 'Cidade',
      valor: filtroCidade,
      onChange: (v) => setFiltroCidade(v),
      padrao: 'todos',
      opcoes: [
        { valor: 'todos', rotulo: 'Todas as Cidades' },
        ...cidadesDisponiveis.map((c) => ({ valor: c, rotulo: c })),
      ],
    },
    {
      id: 'nicho',
      rotulo: 'Nicho',
      valor: filtroNicho,
      onChange: (v) => setFiltroNicho(v),
      padrao: 'todos',
      opcoes: [
        { valor: 'todos', rotulo: 'Todos os Nichos' },
        ...nichosDisponiveis.map((n) => ({ valor: n, rotulo: n })),
      ],
    },
    {
      id: 'responsavel',
      rotulo: 'Responsável',
      valor: filtroResponsavel,
      onChange: (v) => setFiltroResponsavel(v),
      padrao: 'todos',
      opcoes: [
        { valor: 'todos', rotulo: 'Todos os Responsáveis' },
        { valor: 'sem_responsavel', rotulo: 'Não Atribuídos' },
        ...membros.map((m) => ({ valor: m.id, rotulo: m.nome })),
      ],
    },
    {
      id: 'origem',
      rotulo: 'Origem',
      valor: filtroOrigem,
      onChange: (v) => setFiltroOrigem(v),
      padrao: 'todos',
      opcoes: [
        { valor: 'todos', rotulo: 'Todas as Origens' },
        { valor: 'presencial', rotulo: 'Presencial' },
        { valor: 'ligacao', rotulo: 'Ligação' },
        { valor: 'whatsapp', rotulo: 'WhatsApp' },
        { valor: 'instagram', rotulo: 'Instagram' },
        { valor: 'google', rotulo: 'Google' },
        { valor: 'site', rotulo: 'Site' },
        { valor: 'webhook_ads', rotulo: 'Meta Ads' },
        { valor: 'formulario', rotulo: 'Formulário' },
        { valor: 'indicacao', rotulo: 'Indicação' },
        { valor: 'manual', rotulo: 'Manual' },
      ],
    },
  ], [
    filtroStatus,
    filtroTier,
    filtroCidade,
    filtroNicho,
    cidadesDisponiveis,
    nichosDisponiveis,
    filtroResponsavel,
    filtroOrigem,
    membros,
  ]);

  return (
    <div className="space-y-6 pb-12 animate-fade-in w-full min-w-0 max-w-full">
      {/* ──────────────── Topo: Seletor de Contexto (Agência vs Clientes) & Pipeline ──────────────── */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-4 rounded-2xl bg-card border border-border shadow-sm w-full min-w-0">
        {/* Lado Esquerdo: Identificador Estrito de Escopo do CRM */}
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-accent/40 border border-border/80 text-xs">
            {contextoClienteId ? (
              (() => {
                const cli = clientes.find((c) => c.id === contextoClienteId);
                return (
                  <div className="flex items-center gap-2">
                    <ClienteAvatar
                      nome={cli?.nome || 'Cliente'}
                      cor={cli?.cor}
                      fotoUrl={cli?.foto_url}
                      tamanho="xs"
                    />
                    <span className="font-bold text-foreground">{cli?.nome || 'Cliente'}</span>
                    <Badge variant="brand" className="text-[10px] py-0 px-1.5 h-5">
                      CRM Exclusivo
                    </Badge>
                  </div>
                );
              })()
            ) : (
              <div className="flex items-center gap-2">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <span className="font-bold text-foreground">Agência GENS</span>
                <Badge variant="brand" className="text-[10px] py-0 px-1.5 h-5">
                  Prospecção Interna
                </Badge>
              </div>
            )}
          </div>

          {/* Pipeline Selector & Ações de Funil */}
          <div className="flex flex-wrap items-center gap-1.5 sm:pl-2 sm:border-l border-border/70 w-full sm:w-auto min-w-0">
            {pipelines.length > 0 && (
              <>
                <Layers className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <Select
                  value={pipelineAtivoId || ''}
                  onChange={(e) => setPipelineAtivoId(e.target.value)}
                  className="text-xs h-10 md:h-9 font-semibold min-w-0 flex-1 sm:flex-none sm:min-w-[160px]"
                >
                  {pipelines.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} {p.padrao ? '★' : ''}
                    </option>
                  ))}
                </Select>

                {pipelineAtivo && (
                  <Tip label="Editar etapas e configurações deste funil">
                    <button
                      type="button"
                      onClick={() => {
                        setPipelineParaEditar(pipelineAtivo);
                        setShowPipelineModal(true);
                      }}
                      className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent rounded-xl transition-colors cursor-pointer"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </Tip>
                )}
              </>
            )}

            <Tip label="Criar novo funil de vendas">
              <button
                type="button"
                onClick={() => {
                  setPipelineParaEditar(null);
                  setShowPipelineModal(true);
                }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-accent/70 hover:bg-accent text-foreground transition-colors border border-border cursor-pointer h-10 md:h-9"
              >
                <Plus className="w-3.5 h-3.5 text-primary" />
                <span className="inline">Novo Funil</span>
              </button>
            </Tip>
          </div>
        </div>

        {/* Lado Direito: Ações Principais */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-between sm:justify-end">
          {/* Alternador de Visualização (Kanban vs Tabela) */}
          <div className="flex items-center p-0.5 rounded-xl bg-accent/40 border border-border/80">
            <Tip label="Visualização em Kanban">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`p-2 rounded-lg text-xs transition-all cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-card text-foreground shadow-sm font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Columns3 className="w-4 h-4" />
              </button>
            </Tip>
            <Tip label="Visualização em Tabela">
              <button
                type="button"
                onClick={() => setViewMode('tabela')}
                className={`p-2 rounded-lg text-xs transition-all cursor-pointer ${
                  viewMode === 'tabela'
                    ? 'bg-card text-foreground shadow-sm font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <TableIcon className="w-4 h-4" />
              </button>
            </Tip>
          </div>

          {/* Atualizar */}
          <Tip label="Atualizar funil">
            <Button
              variant="outline"
              size="sm"
              onClick={() => carregarNegocios(false)}
              disabled={loading || recarregando}
              className="h-10 w-10 md:h-9 md:w-9 p-0 rounded-xl"
            >
              <RefreshCw className={`w-4 h-4 ${recarregando ? 'animate-spin' : ''}`} />
            </Button>
          </Tip>

          {/* Controle do Agente de IA: Toggle simples para secretária ou Configuração completa para Admin */}
          {usuarioPapel === 'cliente' ? (
            <Tip label={aiAtivo ? 'IA Ativa (Clique para pausar atendimento automático)' : 'IA Pausada (Clique para ligar)'}>
              <button
                type="button"
                onClick={handleAlternarAi}
                disabled={alternandoAi}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all shadow-2xs cursor-pointer h-10 md:h-9 ${
                  aiAtivo
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                    : 'bg-muted/40 text-muted-foreground border-border/80 hover:bg-muted/60'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${aiAtivo ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/50'}`} />
                <Sparkles className={`w-3.5 h-3.5 ${aiAtivo ? 'text-emerald-500' : 'text-muted-foreground'}`} />
                <span>{aiAtivo ? 'IA Ligada' : 'IA Desligada'}</span>
              </button>
            </Tip>
          ) : (
            <Tip label="Configurar Agente de IA (OpenAI, Gemini, Claude) para atendimento e CRM">
              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 hover:bg-purple-500/20 transition-all shadow-2xs cursor-pointer h-10 md:h-9"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                <span className="inline">Agente IA SDR</span>
              </button>
            </Tip>
          )}

          {/* Botão + Nova Oportunidade */}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setNovoModalEstagioId(null);
              setShowNovoModal(true);
            }}
            disabled={!pipelineAtivoId || estagios.length === 0}
            className="h-10 md:h-9 text-xs font-semibold shadow-sm rounded-xl px-4"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Nova Oportunidade
          </Button>
        </div>
      </div>

      {/* ──────────────── Painéis Executivos (Pipeline Value, Deal Activity, Conversão & Metas) ──────────────── */}
      <HeroGradientPanel
        eyebrow="Gestão Comercial"
        title={pipelineAtivo?.nome || 'Funil de Prospecção'}
        badge={`${metricas?.negociosAbertos || 0} oportunidades ativas`}
        badgeIcon={Target}
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Painel 1: Pipeline Value */}
          <div className="p-4 sm:p-5 rounded-2xl bg-card/90 backdrop-blur-xs border border-border/70 shadow-2xs flex flex-col justify-between hover:border-border transition-all">
          <div className="flex items-center justify-between pb-3 border-b border-border/50">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary" />
              <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                Pipeline Value
              </h3>
            </div>
            <Tip label="Volume financeiro total sob negociação no funil vs receita já convertida neste ciclo.">
              <span className="text-[11px] font-sans tabular-nums text-muted-foreground/70 cursor-help px-1.5 py-0.5 rounded-full bg-muted/60">
                ⓘ
              </span>
            </Tip>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3.5">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Volume em Negociação</p>
              <p className="text-xl sm:text-2xl font-bold font-display text-foreground tracking-tight mt-0.5">
                {formatarMoeda(metricas?.valorTotalAberto || 0)}
              </p>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="inline-flex items-center text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">
                  ↑ {metricas?.negociosAbertos || 0} ativas
                </span>
              </div>
            </div>

            <div className="border-l border-border/40 pl-4">
              <p className="text-[11px] font-medium text-muted-foreground">Receita Ganha</p>
              <p className="text-xl sm:text-2xl font-bold font-display text-emerald-600 dark:text-emerald-400 tracking-tight mt-0.5">
                {formatarMoeda(metricas?.valorTotalGanho || 0)}
              </p>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="inline-flex items-center text-[10px] font-medium text-muted-foreground">
                  {metricas?.negociosGanhos || 0} negócios ganhos
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Painel 2: Deal Activity */}
        <div className="p-4 sm:p-5 rounded-2xl bg-card/90 backdrop-blur-xs border border-border/70 shadow-2xs flex flex-col justify-between hover:border-border transition-all">
          <div className="flex items-center justify-between pb-3 border-b border-border/50">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                Deal Activity
              </h3>
            </div>
            <Tip label="Ritmo da prospecção comercial: oportunidades em aberto e leads que exigem atenção imediata.">
              <span className="text-[11px] font-sans tabular-nums text-muted-foreground/70 cursor-help px-1.5 py-0.5 rounded-full bg-muted/60">
                ⓘ
              </span>
            </Tip>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3.5">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Oportunidades em Aberto</p>
              <p className="text-xl sm:text-2xl font-bold font-display text-foreground tracking-tight mt-0.5">
                {metricas?.negociosAbertos || 0}
              </p>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="text-[10px] text-muted-foreground">
                  Cadência SDR ativa
                </span>
              </div>
            </div>

            <div className="border-l border-border/40 pl-4">
              <p className="text-[11px] font-medium text-muted-foreground">Atenção Comercial</p>
              <p className={`text-xl sm:text-2xl font-bold font-display tracking-tight mt-0.5 ${totalEstagnados > 0 ? 'text-amber-500' : 'text-foreground'}`}>
                {totalEstagnados}
              </p>
              <div className="flex items-center gap-1 mt-1.5">
                {totalEstagnados > 0 ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded-full">
                    <AlertTriangle className="w-3 h-3" /> sem contato &gt; 7d
                  </span>
                ) : (
                  <span className="text-[10px] text-emerald-500 font-medium">
                    Tudo em dia
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Painel 3: Conversion & Metas */}
        <div className="p-4 sm:p-5 rounded-2xl bg-card/90 backdrop-blur-xs border border-border/70 shadow-2xs flex flex-col justify-between hover:border-border transition-all">
          <div className="flex items-center justify-between pb-3 border-b border-border/50">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                Conversion & Metas
              </h3>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFormMetaClientes(metaNovosClientes);
                setFormMetaReceita(metaReceita);
                setModalMetaAberto(true);
              }}
              className="h-6 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-full"
            >
              <Settings className="w-3 h-3 mr-1" />
              Metas
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3.5">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Win Rate Geral</p>
              <p className="text-xl sm:text-2xl font-bold font-display text-foreground tracking-tight mt-0.5">
                {(metricas?.taxaConversao || 0).toFixed(1)}%
              </p>
              <div className="flex items-center gap-1 mt-1.5">
                <span className="text-[10px] text-muted-foreground">
                  {metricas?.negociosGanhos || 0}G / {metricas?.negociosPerdidos || 0}P
                </span>
              </div>
            </div>

            <div className="border-l border-border/40 pl-4 space-y-2">
              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground font-medium">Meta Clientes</span>
                  <span className="font-sans tabular-nums text-[10px] font-bold text-foreground">
                    {dadosMetas.totalGanhosMes}/{metaNovosClientes}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-border overflow-hidden mt-1">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(dadosMetas.pctClientes, 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground font-medium">Meta Receita</span>
                  <span className="font-sans tabular-nums text-[10px] font-bold text-foreground">
                    {dadosMetas.pctReceita}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-border overflow-hidden mt-1">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(dadosMetas.pctReceita, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
      </HeroGradientPanel>

      {/* ──────────────── Barra de Filtros & Busca ──────────────── */}
      <FilterBar
        busca={busca}
        onBusca={setBusca}
        placeholder="Buscar por lead, empresa, e-mail..."
        filtros={filtrosCrm}
      />

      {/* ──────────────── Conteúdo Principal (Kanban ou Tabela) ──────────────── */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Spinner className="w-8 h-8 text-primary" />
          <p className="text-xs text-muted-foreground">Carregando oportunidades do funil...</p>
        </div>
      ) : estagios.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-border bg-card/50 max-w-lg mx-auto">
          <Target className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <h3 className="font-display font-semibold text-foreground">
            {contextoClienteId ? 'Funil do cliente pronto para inicializar' : 'Funil da Agência'}
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1 mb-4">
            Gere o funil de vendas com as etapas comerciais padrão para começar a gerenciar leads e oportunidades.
          </p>
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => carregarPipelines()}
              className="text-xs font-semibold shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Carregar Funil Padrão
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPipelineParaEditar(null);
                setShowPipelineModal(true);
              }}
              className="text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Criar Novo Funil
            </Button>
          </div>
        </div>
      ) : viewMode === 'kanban' ? (
        <CrmKanban
          estagios={estagios}
          negocios={negociosFiltrados}
          onMoverNegocio={handleMoverNegocio}
          onAbrirNegocio={(neg) => setDealDrawerId(neg.id)}
          onNovoNegocioNoEstagio={(estagioId) => {
            setNovoModalEstagioId(estagioId);
            setShowNovoModal(true);
          }}
        />
      ) : (
        <CrmTabela
          negocios={negociosFiltrados}
          estagios={estagios}
          onAbrirNegocio={(neg) => setDealDrawerId(neg.id)}
        />
      )}

      {/* ──────────────── Drawer de Detalhes da Oportunidade ──────────────── */}
      <CrmDealDrawer
        negocioId={dealDrawerId}
        estagios={estagios}
        membros={membros}
        onClose={() => setDealDrawerId(null)}
        onAtualizado={() => carregarNegocios(true)}
        showToast={showToast}
      />

      {/* ──────────────── Modal Criar Nova Oportunidade ──────────────── */}
      {pipelineAtivoId && (
        <CrmNovoNegocioModal
          open={showNovoModal}
          onClose={() => {
            setShowNovoModal(false);
            setNovoModalEstagioId(null);
          }}
          pipelineId={pipelineAtivoId}
          estagios={estagios}
          estagioInicialId={novoModalEstagioId}
          clienteId={contextoClienteId}
          membros={membros}
          onCriado={(novoNeg) => {
            setNegocios((prev) => [novoNeg, ...prev]);
            carregarNegocios(true);
          }}
          showToast={showToast}
        />
      )}

      {/* ──────────────── Modal Criar / Editar Funil de Vendas ──────────────── */}
      <CrmPipelineModal
        open={showPipelineModal}
        onClose={() => {
          setShowPipelineModal(false);
          setPipelineParaEditar(null);
        }}
        clienteId={contextoClienteId}
        pipelineParaEditar={pipelineParaEditar}
        onSalvo={() => carregarPipelines()}
        showToast={showToast}
      />

      {/* ──────────────── Modal Configuração Agente de IA SDR ──────────────── */}
      <CrmAiConfigModal
        open={showAiModal}
        onClose={() => setShowAiModal(false)}
        clienteId={contextoClienteId}
        pipelines={pipelines}
        showToast={showToast}
      />

      {/* ──────────────── Modal Ajustar Metas Comerciais ──────────────── */}
      {modalMetaAberto && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card text-card-foreground border border-border rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Definir Metas do Mês</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalMetaAberto(false)}
                className="text-muted-foreground hover:text-foreground text-xs p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Defina os objetivos da equipe comercial para o mês corrente. A barra de progresso acompanhará os negócios marcados como "Ganhos".
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Meta de Novos Clientes (quantidade)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={formMetaClientes}
                  onChange={(e) => setFormMetaClientes(Number(e.target.value) || 1)}
                  className="h-10 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Meta de Nova Receita Comercial (R$)
                </label>
                <Input
                  type="number"
                  min={100}
                  step={500}
                  value={formMetaReceita}
                  onChange={(e) => setFormMetaReceita(Number(e.target.value) || 0)}
                  className="h-10 text-xs"
                />
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalMetaAberto(false)}
                className="flex-1 h-10 rounded-full text-xs font-semibold border-border hover:bg-muted"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => salvarMetas(formMetaClientes, formMetaReceita)}
                className="flex-1 h-10 rounded-full text-xs font-semibold bg-primary text-primary-foreground hover:opacity-90"
              >
                Salvar Metas
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
