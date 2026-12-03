'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  LayoutTemplate,
  FileText,
  Search,
  Flame,
  History,
  ExternalLink,
  ChevronRight,
  Monitor,
  Smartphone,
  Plus,
  Trash2,
  Check,
  Save,
  RotateCcw,
  MessageCircle,
  Tag,
  Image as ImageIcon,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Menu,
  X,
  Sun,
  Moon,
  ArrowLeft,
  Eye,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { HeatmapCanvasViewer } from '@/components/sites/heatmap-canvas-viewer';
import { avaliarSEOPost, type AvaliacaoSEO } from '@/lib/sites/seo-scorer';
import type { ResumoAnalyticsSite } from '@/lib/sites/analytics-aggregator';
import {
  gerarSlugPost,
  type DispositivoSite,
  type SiteConfigConteudo,
  type SiteHistoricoItem,
  type SitePost,
} from '@/lib/sites/types';

type AbaPainel = 'numeros' | 'site' | 'blog' | 'seo' | 'heatmap' | 'historico';
type BlocoEditorSite =
  | 'whatsapp'
  | 'textos'
  | 'fotos'
  | 'planos'
  | 'sobre'
  | 'contatos'
  | 'integracoes';

interface PostComSEO extends SitePost {
  seo_avaliacao?: AvaliacaoSEO;
}

interface DadosPainel {
  site: {
    id: string;
    nome: string;
    url_site: string;
    site_key: string;
    config_conteudo: SiteConfigConteudo;
    exige_pin: boolean;
    atualizado_em: string;
    cliente?: {
      id: string;
      nome: string;
      cor: string | null;
      foto_url: string | null;
    } | null;
  };
  periodoDias: 7 | 30 | 90;
  analytics: ResumoAnalyticsSite;
  posts: PostComSEO[];
  historico: SiteHistoricoItem[];
}

const MENU_ITENS: { id: AbaPainel; rotulo: string; icone: React.ElementType }[] = [
  { id: 'numeros', rotulo: 'Números do site', icone: BarChart3 },
  { id: 'site', rotulo: 'Site', icone: LayoutTemplate },
  { id: 'blog', rotulo: 'Posts do blog', icone: FileText },
  { id: 'seo', rotulo: 'SEO', icone: Search },
  { id: 'heatmap', rotulo: 'Mapa de calor', icone: Flame },
  { id: 'historico', rotulo: 'Histórico', icone: History },
];

const BLOCOS_SITE: { id: BlocoEditorSite; rotulo: string }[] = [
  { id: 'whatsapp', rotulo: 'WhatsApp' },
  { id: 'textos', rotulo: 'Textos principais' },
  { id: 'fotos', rotulo: 'Fotos' },
  { id: 'planos', rotulo: 'Planos' },
  { id: 'sobre', rotulo: 'Sobre' },
  { id: 'contatos', rotulo: 'Contatos e redes' },
  { id: 'integracoes', rotulo: 'Google e Clarity' },
];

function corNotaSEO(score: number): string {
  if (score >= 80) return 'bg-emerald-600 text-white';
  if (score >= 60) return 'bg-amber-500 text-white';
  return 'bg-rose-600 text-white';
}

export default function PainelSiteClient({ token }: { token: string }) {
  const [dados, setDados] = useState<DadosPainel | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [aba, setAba] = useState<AbaPainel>('numeros');
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [periodoDias, setPeriodoDias] = useState<7 | 30 | 90>(30);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Estados do Editor do Site
  const [blocoAtivo, setBlocoAtivo] = useState<BlocoEditorSite>('whatsapp');
  const [configDraft, setConfigDraft] = useState<SiteConfigConteudo>({});
  const [previewDevice, setPreviewDevice] = useState<DispositivoSite>('desktop');
  const [salvandoSite, setSalvandoSite] = useState(false);
  const [pinAcesso, setPinAcesso] = useState('');
  const iframeEditorRef = useRef<HTMLIFrameElement | null>(null);

  // Estados do Mapa de Calor
  const [heatmapDevice, setHeatmapDevice] = useState<DispositivoSite>('desktop');

  // Estados do Editor de Blog
  const [postEditando, setPostEditando] = useState<Partial<PostComSEO> | null>(null);
  const [salvandoPost, setSalvandoPost] = useState(false);
  const [restaurandoId, setRestaurandoId] = useState<string | null>(null);

  // Inicializa no modo claro acolhedor (estilo editorial da referência), respeitando preferência
  useEffect(() => {
    const salvo = localStorage.getItem('gens_painel_site_theme');
    const inicial: 'light' | 'dark' = salvo === 'dark' ? 'dark' : 'light';
    setTheme(inicial);
    document.documentElement.classList.toggle('dark', inicial === 'dark');
  }, []);

  function alternarTema() {
    const prox = theme === 'light' ? 'dark' : 'light';
    setTheme(prox);
    localStorage.setItem('gens_painel_site_theme', prox);
    document.documentElement.classList.toggle('dark', prox === 'dark');
  }

  const carregarDados = useCallback(
    async (dias: 7 | 30 | 90) => {
      try {
        const res = await fetch(`/api/painel-site/${token}?dias=${dias}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Não foi possível abrir o painel.');
        setDados(json);
        setConfigDraft(json.site.config_conteudo || {});
        setErro(null);
      } catch (e: any) {
        setErro(e.message || 'Erro ao carregar o painel.');
      } finally {
        setCarregando(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void carregarDados(periodoDias);
  }, [carregarDados, periodoDias]);

  // Sincroniza alterações do formulário com a prévia ao vivo em 0ms via postMessage
  useEffect(() => {
    const win = iframeEditorRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ type: 'GENS_PREVIEW_UPDATE', config: configDraft }, '*');
  }, [configDraft, aba, previewDevice]);

  // Escuta clique numa seção dentro da prévia ao vivo para selecionar o bloco correspondente
  useEffect(() => {
    function handleMsg(ev: MessageEvent) {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'GENS_SELECT_BLOCK' && typeof ev.data.bloco === 'string') {
        const b = ev.data.bloco as BlocoEditorSite;
        if (BLOCOS_SITE.some((x) => x.id === b)) {
          setBlocoAtivo(b);
        }
      }
    }
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, []);

  async function salvarConteudoSite(resumoAcao = 'Atualizou conteúdo do site') {
    setSalvandoSite(true);
    try {
      const res = await fetch(`/api/painel-site/${token}/conteudo`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config_conteudo: configDraft,
          resumo: resumoAcao,
          pin: pinAcesso || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao salvar.');
      toast.success('Alterações salvas e publicadas no site!');
      await carregarDados(periodoDias);
    } catch (e: any) {
      toast.error('Não foi possível publicar', { description: e.message });
    } finally {
      setSalvandoSite(false);
    }
  }

  const avaliacaoPostAoVivo = useMemo(() => {
    if (!postEditando) return null;
    return avaliarSEOPost({
      titulo: postEditando.titulo || '',
      resumo: postEditando.resumo || '',
      conteudoMarkdown: postEditando.conteudo_markdown || '',
      palavraChaveFoco: postEditando.palavra_chave_foco || '',
      imagemCapaUrl: postEditando.imagem_capa_url || '',
      imagemCapaAlt: postEditando.imagem_capa_alt || '',
    });
  }, [postEditando]);

  async function salvarPostBlog(statusDesejado: 'rascunho' | 'publicado') {
    if (!postEditando?.titulo?.trim()) {
      toast.error('Dê um título para o post antes de salvar.');
      return;
    }
    setSalvandoPost(true);
    try {
      const metodo = postEditando.id ? 'PATCH' : 'POST';
      const res = await fetch(`/api/painel-site/${token}/posts`, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...postEditando,
          status: statusDesejado,
          pin: pinAcesso || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar post.');
      toast.success(
        statusDesejado === 'publicado'
          ? 'Post publicado no blog!'
          : 'Rascunho salvo com sucesso!'
      );
      setPostEditando(null);
      await carregarDados(periodoDias);
    } catch (e: any) {
      toast.error('Não foi possível salvar o post', { description: e.message });
    } finally {
      setSalvandoPost(false);
    }
  }

  async function excluirPostBlog(id: string) {
    if (!window.confirm('Tem certeza que deseja apagar este post do blog?')) return;
    try {
      const qs = new URLSearchParams({ id });
      if (pinAcesso) qs.set('pin', pinAcesso);
      const res = await fetch(`/api/painel-site/${token}/posts?${qs.toString()}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Não foi possível excluir.');
      toast.success('Post removido.');
      setPostEditando(null);
      await carregarDados(periodoDias);
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function restaurarVersao(historicoId: string) {
    setRestaurandoId(historicoId);
    try {
      const res = await fetch(`/api/painel-site/${token}/restaurar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          historico_id: historicoId,
          pin: pinAcesso || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Não foi possível restaurar.');
      toast.success('Versão restaurada e publicada!');
      await carregarDados(periodoDias);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setRestaurandoId(null);
    }
  }

  if (carregando) {
    return (
      <div className="min-h-dvh bg-background flex flex-col items-center justify-center gap-3 p-6">
        <Spinner size="md" />
        <p className="text-sm text-muted-foreground">Abrindo o painel do seu site...</p>
      </div>
    );
  }

  if (erro || !dados) {
    return (
      <div className="min-h-dvh bg-background flex flex-col items-center justify-center p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-destructive mb-2" />
        <h1 className="font-display text-lg font-bold text-foreground">Painel indisponível</h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm">
          {erro || 'Este link de painel não foi encontrado. Solicite o link atualizado à Agência GENS.'}
        </p>
      </div>
    );
  }

  const { site, analytics, posts, historico } = dados;
  const iniciais = site.nome
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const postsParaMelhorar = [...posts]
    .sort((a, b) => a.seo_score - b.seo_score)
    .slice(0, 4);

  const previewEditorUrl = (() => {
    try {
      const u = new URL(site.url_site);
      u.searchParams.set('gens_preview', '1');
      u.searchParams.set('gens_editor', '1');
      return u.toString();
    } catch {
      return site.url_site;
    }
  })();

  const seletorPeriodo = (
    <div className="inline-flex items-center gap-1 rounded-full bg-card border border-border p-1 shadow-2xs">
      {([7, 30, 90] as const).map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => setPeriodoDias(d)}
          data-compact="true"
          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            periodoDias === d
              ? 'bg-foreground text-background shadow-2xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {d} dias
        </button>
      ))}
    </div>
  );

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-background text-foreground flex flex-col lg:flex-row font-sans">
      {/* Topbar Mobile */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-3 bg-card/95 backdrop-blur-md border-b border-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMenuMobileAberto(true)}
            data-compact="true"
            className="size-9 rounded-xl border border-border flex items-center justify-center text-foreground shrink-0"
            aria-label="Menu do painel"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground truncate">{site.nome}</p>
            <p className="text-[11px] text-muted-foreground truncate">Painel do site</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={alternarTema}
            data-compact="true"
            className="size-9 rounded-xl border border-border bg-card flex items-center justify-center text-foreground"
            aria-label="Alternar tema"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <a
            href={site.url_site}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-xl border border-border bg-card text-xs font-semibold text-foreground"
          >
            <span>Ver site</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      {/* Overlay Mobile */}
      {menuMobileAberto && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMenuMobileAberto(false)}
        />
      )}

      {/* Sidebar Esquerda (Estilo Editorial Acolhedor das Referências) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-dvh w-64 shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col justify-between p-4 transition-transform duration-200 ${
          menuMobileAberto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col gap-6">
          {/* Identidade do Site */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-10 rounded-xl bg-foreground text-background font-display font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                {iniciais || 'GS'}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground truncate">{site.nome}</p>
                <p className="text-xs text-muted-foreground truncate">Painel do site</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMenuMobileAberto(false)}
              data-compact="true"
              className="lg:hidden size-8 rounded-lg flex items-center justify-center text-muted-foreground"
              aria-label="Fechar menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navegação das 6 Áreas */}
          <nav className="flex flex-col gap-1" aria-label="Áreas do painel do site">
            {MENU_ITENS.map((item) => {
              const Icone = item.icone;
              const ativo = aba === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setAba(item.id);
                    setMenuMobileAberto(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer text-left ${
                    ativo
                      ? 'bg-foreground text-background shadow-xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-sidebar-accent'
                  }`}
                >
                  <Icone className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.rotulo}</span>
                </button>
              );
            })}
          </nav>

          {site.exige_pin && (
            <div className="px-2 pt-2 border-t border-sidebar-border flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground">
                PIN de publicação
              </label>
              <Input
                type="password"
                placeholder="Digite o PIN..."
                value={pinAcesso}
                onChange={(e) => setPinAcesso(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          )}
        </div>

        {/* Rodapé da Sidebar */}
        <div className="flex flex-col gap-2 pt-4 border-t border-sidebar-border">
          <div className="hidden lg:flex items-center justify-between px-2">
            <a
              href={site.url_site}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ver o site</span>
            </a>
            <button
              type="button"
              onClick={alternarTema}
              data-compact="true"
              className="p-1.5 rounded-lg hover:bg-sidebar-accent text-muted-foreground hover:text-foreground cursor-pointer"
              title="Alternar tema claro/escuro"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="px-2 py-1.5 rounded-xl bg-accent/50 text-[11px] text-muted-foreground">
            Criado por <strong className="text-foreground font-semibold">Agência GENS</strong>
          </div>
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <main className="flex-1 min-w-0 max-w-full p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* ══════════════════ 1. NÚMEROS DO SITE ══════════════════ */}
        {aba === 'numeros' && (
          <div className="flex flex-col gap-6 max-w-5xl w-full mx-auto animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                  Números do site
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Olá! Contados pelo próprio site, sem cookies. Robôs e buscadores ficam de fora.
                </p>
              </div>
              {seletorPeriodo}
            </div>

            {/* 3 KPIs Principais */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-2 shadow-2xs">
                <span className="size-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </span>
                <p className="font-display text-3xl font-bold tabular-nums text-foreground mt-1">
                  {analytics.visitas.toLocaleString('pt-BR')}
                </p>
                <p className="text-xs text-muted-foreground">visitas (chegadas ao site)</p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-2 shadow-2xs">
                <span className="size-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Eye className="w-4 h-4" />
                </span>
                <p className="font-display text-3xl font-bold tabular-nums text-foreground mt-1">
                  {analytics.paginasVistas.toLocaleString('pt-BR')}
                </p>
                <p className="text-xs text-muted-foreground">páginas vistas</p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-2 shadow-2xs">
                <span className="size-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <MessageCircle className="w-4 h-4" />
                </span>
                <p className="font-display text-3xl font-bold tabular-nums text-foreground mt-1">
                  {analytics.cliquesWhatsapp.toLocaleString('pt-BR')}
                </p>
                <p className="text-xs text-muted-foreground">
                  cliques no WhatsApp · {analytics.taxaConversaoWhatsapp}% das visitas
                </p>
              </div>
            </div>

            {/* Ranking de Botões de WhatsApp (se houver cliques) */}
            {analytics.botoesWhatsapp.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-3 shadow-2xs">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-500" />
                  <span>Em qual botão do WhatsApp mais clicam</span>
                </h2>
                <div className="flex flex-col gap-2">
                  {analytics.botoesWhatsapp.slice(0, 5).map((b, i) => (
                    <div key={i} className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-foreground truncate">{b.label}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-24 sm:w-36 h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${b.percentual}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold text-foreground w-16 text-right">
                          {b.cliques} ({b.percentual}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Grid Inferior: Melhorar Primeiro + Atalhos */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Melhorar Primeiro */}
              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-3 shadow-2xs min-w-0">
                <div>
                  <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>Melhorar primeiro</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Posts com a nota de SEO mais baixa. Abra e siga o &ldquo;Próximo passo&rdquo;.
                  </p>
                </div>

                {postsParaMelhorar.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-5 text-center">
                    <p className="text-xs text-muted-foreground">
                      Você ainda não tem posts no blog. Escrever sobre dúvidas dos seus clientes ajuda seu site a aparecer de graça no Google!
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      className="mt-3"
                      onClick={() => {
                        setPostEditando({
                          titulo: '',
                          resumo: '',
                          conteudo_markdown: '',
                          palavra_chave_foco: '',
                          status: 'rascunho',
                        });
                        setAba('blog');
                      }}
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> Escrever primeiro post
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col divide-y divide-border">
                    {postsParaMelhorar.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPostEditando(p);
                          setAba('blog');
                        }}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-accent/40 rounded-lg px-2 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`size-8 rounded-full text-xs font-bold font-mono flex items-center justify-center shrink-0 ${corNotaSEO(
                              p.seo_score
                            )}`}
                          >
                            {p.seo_score}
                          </span>
                          <span className="text-xs font-semibold text-foreground line-clamp-2">
                            {p.titulo}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Atalhos */}
              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-3 shadow-2xs min-w-0">
                <h2 className="text-sm font-bold text-foreground">⚡ Atalhos</h2>
                <div className="flex flex-col divide-y divide-border">
                  {[
                    {
                      rotulo: 'Escrever um post',
                      icone: FileText,
                      cor: 'text-sky-500 bg-sky-500/10',
                      acao: () => {
                        setPostEditando({
                          titulo: '',
                          resumo: '',
                          conteudo_markdown: '',
                          palavra_chave_foco: '',
                          status: 'rascunho',
                        });
                        setAba('blog');
                      },
                    },
                    {
                      rotulo: 'Trocar o número do WhatsApp',
                      icone: MessageCircle,
                      cor: 'text-emerald-500 bg-emerald-500/10',
                      acao: () => {
                        setBlocoAtivo('whatsapp');
                        setAba('site');
                      },
                    },
                    {
                      rotulo: 'Mudar preços e planos',
                      icone: Tag,
                      cor: 'text-amber-500 bg-amber-500/10',
                      acao: () => {
                        setBlocoAtivo('planos');
                        setAba('site');
                      },
                    },
                    {
                      rotulo: 'Trocar fotos do site',
                      icone: ImageIcon,
                      cor: 'text-violet-500 bg-violet-500/10',
                      acao: () => {
                        setBlocoAtivo('fotos');
                        setAba('site');
                      },
                    },
                    {
                      rotulo: 'Ver onde as pessoas clicam',
                      icone: Flame,
                      cor: 'text-orange-500 bg-orange-500/10',
                      acao: () => setAba('heatmap'),
                    },
                  ].map((at, idx) => {
                    const Icone = at.icone;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={at.acao}
                        className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-accent/40 rounded-lg transition-colors cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`size-7 rounded-lg flex items-center justify-center shrink-0 ${at.cor}`}>
                            <Icone className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-xs font-semibold text-foreground truncate">
                            {at.rotulo}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════ 2. EDITOR DO SITE + PRÉVIA AO VIVO ══════════════════ */}
        {aba === 'site' && (
          <div className="flex flex-col gap-5 w-full animate-fade-in">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                  Site
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Clique numa parte do site, ao lado, para editar. As mudanças aparecem na prévia na hora; salve para publicar.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                onClick={() => salvarConteudoSite(`Editou a seção "${BLOCOS_SITE.find((b) => b.id === blocoAtivo)?.rotulo}"`)}
                loading={salvandoSite}
                className="rounded-full px-5 font-bold"
              >
                <Save className="w-4 h-4 mr-1.5" />
                Salvar e publicar
              </Button>
            </div>

            {/* Pílulas de Blocos */}
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1 scrollbar-none">
              {BLOCOS_SITE.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBlocoAtivo(b.id)}
                  data-compact="true"
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    blocoAtivo === b.id
                      ? 'bg-foreground text-background border-foreground shadow-2xs'
                      : 'bg-card border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {b.rotulo}
                </button>
              ))}
            </div>

            {/* Split: Formulário Simples à esquerda + Prévia ao Vivo à direita */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Formulário do Bloco */}
              <div className="xl:col-span-5 rounded-2xl border border-border bg-card p-5 flex flex-col gap-4 shadow-2xs min-w-0">
                {blocoAtivo === 'whatsapp' && (
                  <>
                    <div>
                      <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                        <MessageCircle className="w-4 h-4 text-emerald-500" />
                        <span>WhatsApp</span>
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Muda todos os botões de WhatsApp do site de uma vez só.
                      </p>
                    </div>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Número (55 + DDD + número)</span>
                      <Input
                        placeholder="Ex.: 5511999999999"
                        value={configDraft.whatsapp?.numero || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            whatsapp: { ...c.whatsapp, numero: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">
                        Mensagem pronta (já aparece escrita quando a pessoa abre o WhatsApp)
                      </span>
                      <Textarea
                        rows={3}
                        placeholder="Olá! Vim pelo site e quero saber mais..."
                        value={configDraft.whatsapp?.mensagemPadrao || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            whatsapp: { ...c.whatsapp, mensagemPadrao: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </>
                )}

                {blocoAtivo === 'textos' && (
                  <>
                    <div>
                      <h2 className="text-base font-bold text-foreground">Textos principais</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Use **palavra** para destacar em negrito e __trecho__ para sublinhar.
                      </p>
                    </div>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Título principal do topo</span>
                      <Textarea
                        rows={2}
                        value={configDraft.textos?.headline || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            textos: { ...c.textos, headline: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Subtítulo / explicação abaixo do título</span>
                      <Textarea
                        rows={3}
                        value={configDraft.textos?.subheadline || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            textos: { ...c.textos, subheadline: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Texto do botão principal</span>
                      <Input
                        value={configDraft.textos?.ctaPrincipal || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            textos: { ...c.textos, ctaPrincipal: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </>
                )}

                {blocoAtivo === 'fotos' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-foreground">Fotos do site</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Cole o link da nova foto para substituir nas áreas marcadas do site.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setConfigDraft((c) => ({
                            ...c,
                            fotos: [
                              ...(c.fotos || []),
                              {
                                chave: `foto_${(c.fotos?.length || 0) + 1}`,
                                rotulo: `Foto ${(c.fotos?.length || 0) + 1}`,
                                url: '',
                                alt: '',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar slot
                      </Button>
                    </div>
                    {(configDraft.fotos || []).length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-xl">
                        Nenhum slot de foto cadastrado ainda. Clique em &ldquo;Adicionar slot&rdquo; acima.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {(configDraft.fotos || []).map((f, idx) => (
                          <div key={idx} className="p-3 rounded-xl border border-border bg-accent/20 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <Input
                                value={f.rotulo}
                                onChange={(e) => {
                                  const lista = [...(configDraft.fotos || [])];
                                  lista[idx] = { ...f, rotulo: e.target.value };
                                  setConfigDraft((c) => ({ ...c, fotos: lista }));
                                }}
                                placeholder="Nome da foto (ex.: Foto do Topo)"
                                className="h-8 text-xs font-semibold"
                              />
                              <button
                                type="button"
                                data-compact="true"
                                onClick={() => {
                                  const lista = (configDraft.fotos || []).filter((_, i) => i !== idx);
                                  setConfigDraft((c) => ({ ...c, fotos: lista }));
                                }}
                                className="p-1.5 text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <Input
                              value={f.url}
                              onChange={(e) => {
                                const lista = [...(configDraft.fotos || [])];
                                lista[idx] = { ...f, url: e.target.value };
                                setConfigDraft((c) => ({ ...c, fotos: lista }));
                              }}
                              placeholder="https://... (URL da imagem)"
                              className="h-8 text-xs"
                            />
                            <span className="text-[10px] font-mono text-muted-foreground">
                              Atributo no site: data-gens-img=&quot;{f.chave}&quot;
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {blocoAtivo === 'planos' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-foreground">Preços e Planos</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Atualize valores e descrições dos seus pacotes/serviços.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setConfigDraft((c) => ({
                            ...c,
                            planos: [
                              ...(c.planos || []),
                              {
                                id: `plano_${Date.now()}`,
                                nome: 'Novo Plano',
                                preco: 'R$ 0,00',
                                descricao: '',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" /> Novo plano
                      </Button>
                    </div>
                    {(configDraft.planos || []).length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-xl">
                        Nenhum plano adicionado. Clique em &ldquo;Novo plano&rdquo; para cadastrar seus pacotes.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {(configDraft.planos || []).map((pl, idx) => (
                          <div key={pl.id} className="p-3 rounded-xl border border-border bg-accent/20 flex flex-col gap-2">
                            <div className="grid grid-cols-2 gap-2">
                              <Input
                                value={pl.nome}
                                onChange={(e) => {
                                  const lista = [...(configDraft.planos || [])];
                                  lista[idx] = { ...pl, nome: e.target.value };
                                  setConfigDraft((c) => ({ ...c, planos: lista }));
                                }}
                                placeholder="Nome do plano"
                                className="h-8 text-xs font-bold"
                              />
                              <Input
                                value={pl.preco}
                                onChange={(e) => {
                                  const lista = [...(configDraft.planos || [])];
                                  lista[idx] = { ...pl, preco: e.target.value };
                                  setConfigDraft((c) => ({ ...c, planos: lista }));
                                }}
                                placeholder="Valor (ex: R$ 990)"
                                className="h-8 text-xs font-mono"
                              />
                            </div>
                            <Textarea
                              rows={2}
                              value={pl.descricao}
                              onChange={(e) => {
                                const lista = [...(configDraft.planos || [])];
                                lista[idx] = { ...pl, descricao: e.target.value };
                                setConfigDraft((c) => ({ ...c, planos: lista }));
                              }}
                              placeholder="O que está incluso neste plano..."
                              className="text-xs"
                            />
                            <button
                              type="button"
                              data-compact="true"
                              onClick={() => {
                                const lista = (configDraft.planos || []).filter((_, i) => i !== idx);
                                setConfigDraft((c) => ({ ...c, planos: lista }));
                              }}
                              className="self-end text-[11px] text-destructive hover:underline"
                            >
                              Remover plano
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {blocoAtivo === 'sobre' && (
                  <>
                    <h2 className="text-base font-bold text-foreground">Sobre você / a empresa</h2>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Título da seção Sobre</span>
                      <Input
                        value={configDraft.sobre?.titulo || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            sobre: { ...c.sobre, titulo: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Apresentação / História</span>
                      <Textarea
                        rows={5}
                        value={configDraft.sobre?.bio || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            sobre: { ...c.sobre, bio: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Foto da seção Sobre (URL)</span>
                      <Input
                        placeholder="https://..."
                        value={configDraft.sobre?.fotoUrl || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            sobre: { ...c.sobre, fotoUrl: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </>
                )}

                {blocoAtivo === 'contatos' && (
                  <>
                    <h2 className="text-base font-bold text-foreground">Contatos e redes sociais</h2>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Instagram (@usuario)</span>
                      <Input
                        placeholder="@seuinstagram"
                        value={configDraft.contatos?.instagram || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            contatos: { ...c.contatos, instagram: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">E-mail de contato</span>
                      <Input
                        placeholder="contato@seudominio.com"
                        value={configDraft.contatos?.email || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            contatos: { ...c.contatos, email: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Endereço / Cidade</span>
                      <Input
                        value={configDraft.contatos?.endereco || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            contatos: { ...c.contatos, endereco: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Horário de atendimento</span>
                      <Input
                        placeholder="Seg a Sex, das 9h às 18h"
                        value={configDraft.contatos?.horarioAtendimento || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            contatos: { ...c.contatos, horarioAtendimento: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </>
                )}

                {blocoAtivo === 'integracoes' && (
                  <>
                    <h2 className="text-base font-bold text-foreground">Google, Pixel e Clarity</h2>
                    <p className="text-xs text-muted-foreground -mt-2">
                      Códigos opcionais de anúncios e acompanhamento externo.
                    </p>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Google Analytics (G-XXXXXXX)</span>
                      <Input
                        placeholder="G-..."
                        value={configDraft.integracoes?.googleAnalyticsId || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            integracoes: { ...c.integracoes, googleAnalyticsId: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Meta Pixel ID</span>
                      <Input
                        placeholder="1234567890..."
                        value={configDraft.integracoes?.metaPixelId || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            integracoes: { ...c.integracoes, metaPixelId: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">Microsoft Clarity ID</span>
                      <Input
                        value={configDraft.integracoes?.clarityId || ''}
                        onChange={(e) =>
                          setConfigDraft((c) => ({
                            ...c,
                            integracoes: { ...c.integracoes, clarityId: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </>
                )}
              </div>

              {/* Prévia ao Vivo */}
              <div className="xl:col-span-7 rounded-2xl border border-border bg-card p-4 flex flex-col gap-3 shadow-2xs min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    Prévia ao vivo · clique para editar
                  </span>
                  <div className="inline-flex items-center gap-1 rounded-full bg-muted p-1 border border-border">
                    <button
                      type="button"
                      data-compact="true"
                      onClick={() => setPreviewDevice('desktop')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        previewDevice === 'desktop'
                          ? 'bg-foreground text-background'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" /> Computador
                    </button>
                    <button
                      type="button"
                      data-compact="true"
                      onClick={() => setPreviewDevice('mobile')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        previewDevice === 'mobile'
                          ? 'bg-foreground text-background'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" /> Celular
                    </button>
                  </div>
                </div>

                <div className="w-full bg-muted/40 rounded-xl p-2 sm:p-3 border border-border/60 flex justify-center overflow-hidden">
                  <div
                    className={`bg-white rounded-xl overflow-hidden border border-border shadow-md transition-all ${
                      previewDevice === 'mobile' ? 'w-full max-w-[375px] h-[580px]' : 'w-full h-[560px]'
                    }`}
                  >
                    <iframe
                      ref={iframeEditorRef}
                      src={previewEditorUrl}
                      title="Prévia ao vivo do site"
                      onLoad={() => {
                        iframeEditorRef.current?.contentWindow?.postMessage(
                          { type: 'GENS_PREVIEW_UPDATE', config: configDraft },
                          '*'
                        );
                      }}
                      className="w-full h-full border-0"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════ 3. POSTS DO BLOG ══════════════════ */}
        {aba === 'blog' && (
          <div className="flex flex-col gap-5 max-w-6xl w-full mx-auto animate-fade-in">
            {!postEditando ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                      Posts do blog
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">
                      Escreva artigos respondendo dúvidas dos seus clientes e acompanhe a nota de SEO de cada texto.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() =>
                      setPostEditando({
                        titulo: '',
                        slug: '',
                        resumo: '',
                        conteudo_markdown: '',
                        palavra_chave_foco: '',
                        imagem_capa_url: '',
                        imagem_capa_alt: '',
                        status: 'rascunho',
                      })
                    }
                    className="rounded-full"
                  >
                    <Plus className="w-4 h-4 mr-1.5" /> Escrever novo post
                  </Button>
                </div>

                {posts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center flex flex-col items-center gap-3">
                    <FileText className="w-8 h-8 text-muted-foreground" />
                    <p className="text-sm font-bold text-foreground">Nenhum post publicado ainda</p>
                    <p className="text-xs text-muted-foreground max-w-md">
                      Artigos simples e diretos ajudam seu site a ser encontrado no Google todos os dias sem pagar anúncio.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {posts.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => setPostEditando(p)}
                        className="rounded-2xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-border-strong transition-colors cursor-pointer shadow-2xs"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <span
                            className={`size-10 rounded-full text-xs font-bold font-mono flex items-center justify-center shrink-0 ${corNotaSEO(
                              p.seo_score
                            )}`}
                            title={`Nota de SEO: ${p.seo_score} de 100`}
                          >
                            {p.seo_score}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-bold text-foreground truncate">{p.titulo}</h3>
                              <Badge variant={p.status === 'publicado' ? 'success' : 'muted'}>
                                {p.status === 'publicado' ? 'Publicado' : 'Rascunho'}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                              {p.seo_avaliacao?.proximoPasso || p.resumo || 'Clique para editar e melhorar o SEO.'}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-end sm:self-center" />
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              /* Editor de Post com Guia de SEO em Tempo Real */
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setPostEditando(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" /> Voltar para a lista de posts
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    {postEditando.id && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => excluirPostBlog(postEditando.id!)}
                        className="text-destructive"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" /> Excluir
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={salvandoPost}
                      onClick={() => salvarPostBlog('rascunho')}
                    >
                      Salvar rascunho
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={salvandoPost}
                      onClick={() => salvarPostBlog('publicado')}
                    >
                      <Check className="w-4 h-4 mr-1" /> Publicar no blog
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Campos do Artigo */}
                  <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 flex flex-col gap-4 shadow-2xs min-w-0">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">
                        Assunto principal (como a pessoa pesquisa no Google)
                      </span>
                      <Input
                        placeholder="Ex.: ensaio de marca pessoal em São Paulo"
                        value={postEditando.palavra_chave_foco || ''}
                        onChange={(e) =>
                          setPostEditando((p) => ({ ...p, palavra_chave_foco: e.target.value }))
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">Título do post</span>
                        <span className="font-mono text-muted-foreground">
                          {(postEditando.titulo || '').length} / 65
                        </span>
                      </div>
                      <Input
                        placeholder="Ex.: Quantas fotos você recebe num ensaio de marca pessoal"
                        value={postEditando.titulo || ''}
                        onChange={(e) =>
                          setPostEditando((p) => ({
                            ...p,
                            titulo: e.target.value,
                            slug: p?.id ? p.slug : gerarSlugPost(e.target.value),
                          }))
                        }
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">
                          Resumo para o Google (aparece embaixo do título na busca)
                        </span>
                        <span className="font-mono text-muted-foreground">
                          {(postEditando.resumo || '').length} / 160
                        </span>
                      </div>
                      <Textarea
                        rows={2}
                        placeholder="Explique em 1 ou 2 frases diretas o que o leitor vai descobrir..."
                        value={postEditando.resumo || ''}
                        onChange={(e) =>
                          setPostEditando((p) => ({ ...p, resumo: e.target.value }))
                        }
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-foreground">Foto de capa (URL)</span>
                        <Input
                          placeholder="https://..."
                          value={postEditando.imagem_capa_url || ''}
                          onChange={(e) =>
                            setPostEditando((p) => ({ ...p, imagem_capa_url: e.target.value }))
                          }
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-foreground">Descrição da foto (alt)</span>
                        <Input
                          placeholder="O que aparece na foto..."
                          value={postEditando.imagem_capa_alt || ''}
                          onChange={(e) =>
                            setPostEditando((p) => ({ ...p, imagem_capa_alt: e.target.value }))
                          }
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">
                        Texto do post (use ## para criar subtítulos)
                      </span>
                      <Textarea
                        rows={14}
                        placeholder={"## Por que isso importa\n\nEscreva seu conteúdo de forma natural...\n\n## Próximo passo\n\nFale comigo no WhatsApp para agendar."}
                        value={postEditando.conteudo_markdown || ''}
                        onChange={(e) =>
                          setPostEditando((p) => ({ ...p, conteudo_markdown: e.target.value }))
                        }
                        className="leading-relaxed"
                      />
                    </label>
                  </div>

                  {/* Painel Lateral de Nota de SEO ao Vivo */}
                  {avaliacaoPostAoVivo && (
                    <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 flex flex-col gap-4 shadow-2xs lg:sticky lg:top-6 min-w-0">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`size-14 rounded-2xl font-display text-xl font-bold flex items-center justify-center shrink-0 ${corNotaSEO(
                            avaliacaoPostAoVivo.score
                          )}`}
                        >
                          {avaliacaoPostAoVivo.score}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Nota de SEO (0 a 100)
                          </p>
                          <p className="text-sm font-bold text-foreground mt-0.5">
                            {avaliacaoPostAoVivo.nivel === 'excelente'
                              ? 'Excelente para o Google!'
                              : avaliacaoPostAoVivo.nivel === 'bom'
                              ? 'Bom caminho — falta pouco'
                              : 'Vamos melhorar antes de publicar'}
                          </p>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          Próximo passo recomendado
                        </p>
                        <p className="text-xs text-foreground mt-1 leading-relaxed">
                          {avaliacaoPostAoVivo.proximoPasso}
                        </p>
                      </div>

                      <div className="flex flex-col gap-2.5 pt-1">
                        {avaliacaoPostAoVivo.itens.map((it) => (
                          <div key={it.id} className="flex items-start gap-2.5 text-xs">
                            {it.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <span className="size-4 rounded-full border border-border-strong shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <p className={it.ok ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
                                {it.rotulo}
                              </p>
                              {!it.ok && (
                                <p className="text-[11px] text-muted-foreground/80 mt-0.5">{it.dica}</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════ 4. SEO GERAL DO SITE ══════════════════ */}
        {aba === 'seo' && (
          <div className="flex flex-col gap-5 max-w-3xl w-full mx-auto animate-fade-in">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                SEO do site
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Como a página inicial do seu site aparece no Google e quando alguém manda o link no WhatsApp.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-4 shadow-2xs">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-foreground">
                  Frase principal que define seu negócio no Google
                </span>
                <Input
                  placeholder="Ex.: Fotógrafa de Marca Pessoal em São Paulo"
                  value={configDraft.seoHome?.palavraChavePrincipal || ''}
                  onChange={(e) =>
                    setConfigDraft((c) => ({
                      ...c,
                      seoHome: { ...c.seoHome, palavraChavePrincipal: e.target.value },
                    }))
                  }
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-foreground">Título da página inicial</span>
                <Input
                  placeholder={`${site.nome} — Especialista em...`}
                  value={configDraft.seoHome?.titulo || ''}
                  onChange={(e) =>
                    setConfigDraft((c) => ({
                      ...c,
                      seoHome: { ...c.seoHome, titulo: e.target.value },
                    }))
                  }
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-foreground">Descrição no Google (até 160 letras)</span>
                <Textarea
                  rows={3}
                  maxLength={165}
                  value={configDraft.seoHome?.descricao || ''}
                  onChange={(e) =>
                    setConfigDraft((c) => ({
                      ...c,
                      seoHome: { ...c.seoHome, descricao: e.target.value },
                    }))
                  }
                />
              </label>

              {/* Simulação da Prévia no Google */}
              <div className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Prévia de como aparece no Google
                </span>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 truncate mt-1">
                  {site.url_site}
                </p>
                <p className="text-base font-semibold text-blue-700 dark:text-sky-400 line-clamp-1">
                  {configDraft.seoHome?.titulo || site.nome}
                </p>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {configDraft.seoHome?.descricao ||
                    'Adicione uma descrição acima para convidar as pessoas do Google a entrarem no seu site.'}
                </p>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="primary"
                  loading={salvandoSite}
                  onClick={() => salvarConteudoSite('Atualizou título e descrição de SEO do site')}
                >
                  <Save className="w-4 h-4 mr-1.5" /> Salvar SEO do site
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════ 5. MAPA DE CALOR ══════════════════ */}
        {aba === 'heatmap' && (() => {
          const dadosHeat = analytics.heatmap[heatmapDevice];
          return (
            <div className="flex flex-col gap-5 max-w-6xl w-full mx-auto animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                    Mapa de calor
                  </h1>
                  <p className="text-sm text-muted-foreground mt-1">
                    Onde as pessoas clicam e até onde rolam na página inicial. Contado pelo próprio site, sem cookies.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 rounded-full bg-card border border-border p-1 shadow-2xs">
                    <button
                      type="button"
                      data-compact="true"
                      onClick={() => setHeatmapDevice('desktop')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        heatmapDevice === 'desktop'
                          ? 'bg-foreground text-background'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" /> Computador
                    </button>
                    <button
                      type="button"
                      data-compact="true"
                      onClick={() => setHeatmapDevice('mobile')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        heatmapDevice === 'mobile'
                          ? 'bg-foreground text-background'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" /> Celular
                    </button>
                  </div>
                  {seletorPeriodo}
                </div>
              </div>

              {/* Bloco "O que os dados dizem" */}
              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-3 shadow-2xs">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <span>💡 O que os dados dizem</span>
                </h2>
                <div className="flex flex-col gap-2.5">
                  {dadosHeat.insights.map((ins) => (
                    <div
                      key={ins.id}
                      className={`p-3.5 rounded-xl border flex flex-col gap-1 ${
                        ins.tom === 'alerta'
                          ? 'bg-amber-500/10 border-amber-500/25'
                          : ins.tom === 'positivo'
                          ? 'bg-emerald-500/10 border-emerald-500/25'
                          : 'bg-muted/50 border-border'
                      }`}
                    >
                      <p className="text-xs font-bold text-foreground">{ins.titulo}</p>
                      <p className="text-xs text-muted-foreground leading-relaxed">{ins.detalhe}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Grid: Cliques no Site (Esquerda) + Até onde rolam (Direita) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 min-w-0">
                  <HeatmapCanvasViewer
                    urlSite={site.url_site}
                    device={heatmapDevice}
                    pontos={dadosHeat.pontos}
                    totalCliques={dadosHeat.totalCliques}
                    rageClicks={dadosHeat.rageClicks}
                  />
                </div>

                {/* Coluna "Até onde rolam" */}
                <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 flex flex-col gap-4 shadow-2xs min-w-0">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">👇 Até onde rolam</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      De cada 100 pessoas que abrem a página, quantas chegam a cada parte.
                    </p>
                  </div>

                  {dadosHeat.secoes.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
                      As seções aparecerão automaticamente aqui assim que o site receber os primeiros acessos.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {dadosHeat.secoes.map((sec) => {
                        const fraco = sec.percentual < 55;
                        return (
                          <div key={sec.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem_2.75rem] items-center gap-2.5 text-xs">
                            <span className="font-medium text-foreground truncate" title={sec.rotulo}>
                              {sec.rotulo}
                            </span>
                            <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  fraco ? 'bg-amber-500' : 'bg-emerald-600 dark:bg-emerald-500'
                                }`}
                                style={{ width: `${sec.percentual}%` }}
                              />
                            </div>
                            <span className="font-mono font-bold text-right text-foreground tabular-nums">
                              {sec.percentual}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <p className="text-[11px] text-muted-foreground pt-2 border-t border-border leading-relaxed">
                    Seções em laranja quase ninguém vê. Se algo importante estiver lá, vale subir na página.
                  </p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ══════════════════ 6. HISTÓRICO ══════════════════ */}
        {aba === 'historico' && (
          <div className="flex flex-col gap-5 max-w-3xl w-full mx-auto animate-fade-in">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                Histórico de alterações
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Tudo o que foi publicado no site e no blog. Se precisar, volte para uma versão anterior com 1 clique.
              </p>
            </div>

            {historico.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
                Nenhuma alteração registrada ainda.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {historico.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground">{h.resumo}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {new Date(h.criado_em).toLocaleString('pt-BR')} · {h.autor}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={restaurandoId === h.id}
                      onClick={() => restaurarVersao(h.id)}
                      className="text-xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5 mr-1" /> Restaurar versão
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
