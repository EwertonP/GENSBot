'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Globe,
  Plus,
  ExternalLink,
  Copy,
  Check,
  Code2,
  Settings2,
  Trash2,
  MessageCircle,
  Users,
  FileText,
  Sparkles,
  Lock,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { Cliente } from '@/lib/clientes';
import { HeroGradientPanel, HeroKpiCard } from '@/components/ui/hero-gradient-panel';
import { DialogShell, confirmDialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';

interface SiteItem {
  id: string;
  cliente_id: string | null;
  nome: string;
  url_site: string;
  dominios_permitidos: string[];
  site_key: string;
  token_painel: string;
  pin_acesso: string | null;
  ativo: boolean;
  criado_em: string;
  cliente?: {
    id: string;
    nome: string;
    cor: string | null;
    foto_url: string | null;
  } | null;
  metricas30d?: {
    visitas30d: number;
    cliquesWhatsapp30d: number;
    postsCount: number;
  };
}

interface SitesTabProps {
  clientes: Cliente[];
  clienteFiltroId: string | null;
  showToast: (message: string, type: 'success' | 'error') => void;
}

export function SitesTab({ clientes, clienteFiltroId, showToast }: SitesTabProps) {
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [mostrarTodosNoWorkspace, setMostrarTodosNoWorkspace] = useState(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);

  // Modal: Novo site
  const [novoAberto, setNovoAberto] = useState(false);
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [formNovo, setFormNovo] = useState({
    nome: '',
    url_site: '',
    cliente_id: clienteFiltroId || '',
    whatsapp_numero: '',
  });

  // Modal: Código de instalação (<script> + API Blog)
  const [siteInstalacao, setSiteInstalacao] = useState<SiteItem | null>(null);

  // Modal: Configurações / PIN / Domínios / Excluir
  const [siteConfig, setSiteConfig] = useState<SiteItem | null>(null);
  const [salvandoConfig, setSalvandoConfig] = useState(false);
  const [formConfig, setFormConfig] = useState({
    nome: '',
    url_site: '',
    cliente_id: '',
    dominiosExtras: '',
    pin_acesso: '',
    ativo: true,
  });

  useEffect(() => {
    setFormNovo((prev) => ({
      ...prev,
      cliente_id: clienteFiltroId || prev.cliente_id,
    }));
    setMostrarTodosNoWorkspace(false);
  }, [clienteFiltroId]);

  const carregarSites = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/sites');
      const data = await res.json();
      if (res.ok && Array.isArray(data.sites)) {
        setSites(data.sites);
      } else {
        showToast(data.error || 'Não foi possível carregar os sites.', 'error');
      }
    } catch {
      showToast('Erro de conexão ao buscar sites.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void carregarSites();
  }, [carregarSites]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.agenciagens.com';

  const copiarTexto = async (chave: string, texto: string, aviso = 'Copiado para a área de transferência!') => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(chave);
      showToast(aviso, 'success');
      window.setTimeout(() => {
        setCopiadoId((atual) => (atual === chave ? null : atual));
      }, 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'error');
    }
  };

  const sitesFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return sites.filter((s) => {
      if (clienteFiltroId && !mostrarTodosNoWorkspace && s.cliente_id !== clienteFiltroId) {
        return false;
      }
      if (!q) return true;
      return (
        s.nome.toLowerCase().includes(q) ||
        s.url_site.toLowerCase().includes(q) ||
        (s.cliente?.nome || '').toLowerCase().includes(q)
      );
    });
  }, [sites, busca, clienteFiltroId, mostrarTodosNoWorkspace]);

  const totais = useMemo(() => {
    let visitas = 0;
    let whatsapp = 0;
    let posts = 0;
    let ativos = 0;
    for (const s of sitesFiltrados) {
      if (s.ativo) ativos += 1;
      visitas += s.metricas30d?.visitas30d ?? 0;
      whatsapp += s.metricas30d?.cliquesWhatsapp30d ?? 0;
      posts += s.metricas30d?.postsCount ?? 0;
    }
    const taxaMedia = visitas > 0 ? Math.round((whatsapp / visitas) * 1000) / 10 : 0;
    return { visitas, whatsapp, posts, ativos, taxaMedia };
  }, [sitesFiltrados]);

  const handleCriarSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNovo.nome.trim() || !formNovo.url_site.trim()) {
      showToast('Preencha o nome e o endereço do site.', 'error');
      return;
    }
    setSalvandoNovo(true);
    try {
      const res = await fetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: formNovo.nome.trim(),
          url_site: formNovo.url_site.trim(),
          cliente_id: formNovo.cliente_id || null,
          whatsapp_numero: formNovo.whatsapp_numero.replace(/\D/g, ''),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Erro ao cadastrar site.', 'error');
        return;
      }
      const criado: SiteItem = {
        ...data.site,
        metricas30d: { visitas30d: 0, cliquesWhatsapp30d: 0, postsCount: 0 },
      };
      setSites((prev) => [criado, ...prev]);
      setNovoAberto(false);
      setFormNovo({
        nome: '',
        url_site: '',
        cliente_id: clienteFiltroId || '',
        whatsapp_numero: '',
      });
      setSiteInstalacao(criado);
      showToast('Site criado! Instale o script de 1 linha para ativar o painel.', 'success');
    } catch {
      showToast('Erro de conexão ao criar site.', 'error');
    } finally {
      setSalvandoNovo(false);
    }
  };

  const abrirConfigSite = (site: SiteItem) => {
    setSiteConfig(site);
    setFormConfig({
      nome: site.nome,
      url_site: site.url_site,
      cliente_id: site.cliente_id || '',
      dominiosExtras: (site.dominios_permitidos || []).join(', '),
      pin_acesso: site.pin_acesso || '',
      ativo: site.ativo,
    });
  };

  const handleSalvarConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteConfig) return;
    setSalvandoConfig(true);
    try {
      const dominios = formConfig.dominiosExtras
        .split(',')
        .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
        .filter(Boolean);

      const res = await fetch(`/api/sites/${siteConfig.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: formConfig.nome.trim(),
          url_site: formConfig.url_site.trim(),
          cliente_id: formConfig.cliente_id || null,
          dominios_permitidos: dominios.length > 0 ? dominios : undefined,
          pin_acesso: formConfig.pin_acesso.trim() || null,
          ativo: formConfig.ativo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Erro ao salvar configurações.', 'error');
        return;
      }
      setSites((prev) =>
        prev.map((s) =>
          s.id === siteConfig.id ? { ...data.site, metricas30d: s.metricas30d } : s
        )
      );
      setSiteConfig(null);
      showToast('Configurações do site atualizadas!', 'success');
    } catch {
      showToast('Erro de conexão ao salvar.', 'error');
    } finally {
      setSalvandoConfig(false);
    }
  };

  const handleRegenerarLink = async () => {
    if (!siteConfig) return;
    const ok = await confirmDialog({
      title: 'Gerar novo link do painel?',
      description:
        'O link anterior enviado ao cliente deixará de funcionar imediatamente e um novo endereço exclusivo será gerado.',
      confirmLabel: 'Gerar novo link',
    });
    if (!ok) return;

    setSalvandoConfig(true);
    try {
      const res = await fetch(`/api/sites/${siteConfig.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ regenerar_token: true }),
      });
      const data = await res.json();
      if (res.ok && data.site) {
        const atualizado = { ...data.site, metricas30d: siteConfig.metricas30d };
        setSites((prev) => prev.map((s) => (s.id === siteConfig.id ? atualizado : s)));
        setSiteConfig(atualizado);
        showToast('Novo link do painel gerado com sucesso!', 'success');
      } else {
        showToast(data.error || 'Erro ao regenerar link.', 'error');
      }
    } catch {
      showToast('Erro de conexão.', 'error');
    } finally {
      setSalvandoConfig(false);
    }
  };

  const handleExcluirSite = async () => {
    if (!siteConfig) return;
    const ok = await confirmDialog({
      title: `Excluir "${siteConfig.nome}"?`,
      description:
        'Isso apagará o painel, os números de visitas, o mapa de calor e os posts deste site. Essa ação não pode ser desfeita.',
      confirmLabel: 'Excluir site',
      tone: 'destructive',
    });
    if (!ok) return;

    setSalvandoConfig(true);
    try {
      const res = await fetch(`/api/sites/${siteConfig.id}`, { method: 'DELETE' });
      if (res.ok) {
        setSites((prev) => prev.filter((s) => s.id !== siteConfig.id));
        setSiteConfig(null);
        showToast('Site removido com sucesso.', 'success');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Erro ao excluir site.', 'error');
      }
    } catch {
      showToast('Erro de conexão ao excluir.', 'error');
    } finally {
      setSalvandoConfig(false);
    }
  };

  const enviarPainelWhatsApp = (site: SiteItem) => {
    const linkPainel = `${origin}/painel-site/${site.token_painel}`;
    const pinTxt = site.pin_acesso ? `\n🔒 PIN de acesso: *${site.pin_acesso}*` : '';
    const msg =
      `Olá! Seu site *${site.nome}* já está com o *Painel Personalizado* ativo ✨\n\n` +
      `Por ele você acompanha quantas pessoas visitaram, quantas clicaram no WhatsApp, o mapa de calor de onde clicam/rolam a página, além de editar textos, fotos e posts do blog com nota de SEO:\n\n` +
      `👉 ${linkPainel}${pinTxt}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* HERO EXECUTIVO */}
      <HeroGradientPanel
        eyebrow="Entrega de alto valor percebido"
        title="Painéis Personalizados dos Sites"
        subtitle="Entregue cada site com analytics próprio sem cookies, mapa de calor real, editor ao vivo e blog com nota de SEO."
        badge="SDK Universal · Zero Cookies"
        badgeIcon={ShieldCheck}
        actions={
          <button
            type="button"
            onClick={() => setNovoAberto(true)}
            className="h-10 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 shadow-xs transition-ui cursor-pointer shrink-0"
          >
            <Plus className="size-4" />
            <span>Novo site & painel</span>
          </button>
        }
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
          <HeroKpiCard
            label="Sites ativos"
            value={totais.ativos}
            hint={`${sitesFiltrados.length} ${sitesFiltrados.length === 1 ? 'site listado' : 'sites listados'}`}
            icon={Globe}
            iconTone="primary"
          />
          <HeroKpiCard
            label="Visitas (30 dias)"
            value={totais.visitas.toLocaleString('pt-BR')}
            hint="Pessoas reais · robôs filtrados"
            icon={Users}
            iconTone="sky"
          />
          <HeroKpiCard
            label="Cliques no WhatsApp"
            value={totais.whatsapp.toLocaleString('pt-BR')}
            hint={`${totais.taxaMedia}% das visitas nos últimos 30d`}
            icon={MessageCircle}
            iconTone="emerald"
            valueTone="success"
          />
          <HeroKpiCard
            label="Posts no blog"
            value={totais.posts.toLocaleString('pt-BR')}
            hint="Artigos com termômetro de SEO"
            icon={FileText}
            iconTone="amber"
          />
        </div>
      </HeroGradientPanel>

      {/* BARRA DE BUSCA & FILTRO DE WORKSPACE */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 min-w-0">
        <div className="relative flex-1 min-w-0 max-w-md">
          <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome do site, domínio ou cliente…"
            className="w-full h-10 pl-10 pr-3 rounded-xl border border-border bg-card text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {clienteFiltroId && (
            <button
              type="button"
              onClick={() => setMostrarTodosNoWorkspace((v) => !v)}
              className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-accent text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {mostrarTodosNoWorkspace ? 'Filtrar pelo cliente atual' : 'Ver sites de todos os clientes'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void carregarSites()}
            className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-accent text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* LISTAGEM DE SITES */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
          {[1, 2].map((n) => (
            <Skeleton key={n} className="h-64 rounded-2xl w-full" />
          ))}
        </div>
      ) : sitesFiltrados.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-strong bg-card/60 p-6 sm:p-10 text-center max-w-2xl mx-auto space-y-5">
          <div className="mx-auto size-14 rounded-2xl bg-primary/15 text-primary grid place-items-center">
            <Sparkles className="size-7" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-semibold text-foreground">
              {sites.length === 0
                ? 'Crie o primeiro Painel Personalizado de Site'
                : 'Nenhum site encontrado para este filtro'}
            </h3>
            <p className="text-sm text-muted-foreground max-w-lg mx-auto">
              Funciona em qualquer site que você entregar (Next.js, Astro, WordPress, Cloudflare ou HTML puro) colando apenas 1 linha de código.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            <div className="rounded-2xl border border-border bg-card p-3.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">1. Cadastre</span>
              <p className="text-xs text-muted-foreground mt-1">
                Informe o domínio do site e vincule ao cliente da agência.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-3.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">2. Instale 1 linha</span>
              <p className="text-xs text-muted-foreground mt-1">
                Cole o `&lt;script&gt;` no site para ativar números, mapa de calor e edição ao vivo.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-3.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">3. Entregue</span>
              <p className="text-xs text-muted-foreground mt-1">
                Envie o link exclusivo `/painel-site/...` para o cliente acompanhar tudo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNovoAberto(true)}
              className="h-10 px-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="size-4" />
              <span>Cadastrar primeiro site</span>
            </button>
            {clienteFiltroId && !mostrarTodosNoWorkspace && sites.length > 0 && (
              <button
                type="button"
                onClick={() => setMostrarTodosNoWorkspace(true)}
                className="h-10 px-4 rounded-xl border border-border bg-card hover:bg-accent text-sm font-medium text-foreground cursor-pointer"
              >
                Ver todos os {sites.length} sites da agência
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
          {sitesFiltrados.map((site) => {
            const visitas = site.metricas30d?.visitas30d ?? 0;
            const whats = site.metricas30d?.cliquesWhatsapp30d ?? 0;
            const posts = site.metricas30d?.postsCount ?? 0;
            const conv = visitas > 0 ? Math.round((whats / visitas) * 1000) / 10 : 0;
            const linkPainel = `${origin}/painel-site/${site.token_painel}`;
            const iniciais = site.nome
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() || '')
              .join('');

            return (
              <div
                key={site.id}
                className="rounded-2xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-border-strong transition-ui min-w-0 max-w-full overflow-hidden"
              >
                {/* Topo do Card */}
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="size-11 rounded-xl shrink-0 grid place-items-center font-bold text-sm text-white shadow-2xs"
                      style={{ backgroundColor: site.cliente?.cor || '#3f3d38' }}
                    >
                      {iniciais || 'ST'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-semibold text-base text-foreground truncate max-w-full">
                          {site.nome}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            site.ativo
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              site.ativo ? 'bg-emerald-500' : 'bg-muted-foreground'
                            }`}
                          />
                          {site.ativo ? 'Ativo' : 'Pausado'}
                        </span>
                        {site.pin_acesso && (
                          <span
                            title="Protegido com PIN de acesso"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          >
                            <Lock className="size-2.5" />
                            PIN
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mt-0.5 min-w-0">
                        <a
                          href={site.url_site}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-foreground inline-flex items-center gap-1 truncate max-w-[230px] sm:max-w-[280px]"
                        >
                          <span className="truncate">{site.url_site.replace(/^https?:\/\//, '')}</span>
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                        {site.cliente && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-foreground/80 truncate">
                              {site.cliente.nome}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => abrirConfigSite(site)}
                    aria-label="Configurações do site"
                    className="size-8 rounded-lg border border-border hover:bg-accent text-muted-foreground hover:text-foreground grid place-items-center shrink-0 cursor-pointer"
                  >
                    <Settings2 className="size-4" />
                  </button>
                </div>

                {/* Mini KPIs 30 dias */}
                <div className="grid grid-cols-3 gap-2 min-w-0">
                  <div className="rounded-xl bg-muted/50 border border-border/60 p-2.5 min-w-0">
                    <div className="text-[11px] text-muted-foreground truncate">Visitas (30d)</div>
                    <div className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                      {visitas.toLocaleString('pt-BR')}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 p-2.5 min-w-0">
                    <div className="text-[11px] text-muted-foreground truncate">WhatsApp (30d)</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5 min-w-0">
                      <span className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {whats.toLocaleString('pt-BR')}
                      </span>
                      <span className="text-[10px] font-medium text-muted-foreground truncate">
                        ({conv}%)
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-muted/50 border border-border/60 p-2.5 min-w-0">
                    <div className="text-[11px] text-muted-foreground truncate">Posts blog</div>
                    <div className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                      {posts.toLocaleString('pt-BR')}
                    </div>
                  </div>
                </div>

                {/* Ações do Painel */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60 min-w-0">
                  <a
                    href={linkPainel}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold inline-flex items-center gap-1.5 transition-ui"
                  >
                    <span>Abrir Painel</span>
                    <ExternalLink className="size-3.5" />
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      void copiarTexto(`link-${site.id}`, linkPainel, 'Link do painel do cliente copiado!')
                    }
                    className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-accent text-xs font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiadoId === `link-${site.id}` ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="size-3.5 text-muted-foreground" />
                    )}
                    <span>Copiar link</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => enviarPainelWhatsApp(site)}
                    className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-accent text-xs font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="size-3.5 text-emerald-500" />
                    <span>Enviar ao cliente</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSiteInstalacao(site)}
                    className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-accent text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 sm:ml-auto cursor-pointer"
                  >
                    <Code2 className="size-3.5" />
                    <span>Script & API</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL 1: CADASTRAR NOVO SITE */}
      <DialogShell
        open={novoAberto}
        onRequestClose={() => setNovoAberto(false)}
        aria-label="Cadastrar novo site e painel"
        className="w-full sm:max-w-lg"
      >
        <form onSubmit={handleCriarSite} className="flex flex-col max-h-[88dvh] min-w-0">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-foreground">Novo Site & Painel Personalizado</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Gera automaticamente o link do cliente, o mapa de calor e o SDK sem cookies.
              </p>
            </div>
          </div>

          <div className="p-5 space-y-4 overflow-y-auto min-w-0">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Nome do site / projeto *
              </label>
              <input
                type="text"
                required
                value={formNovo.nome}
                onChange={(e) => setFormNovo((p) => ({ ...p, nome: e.target.value }))}
                placeholder="Ex.: Lia Arruda Studio"
                className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Endereço (URL) do site *
              </label>
              <input
                type="text"
                required
                value={formNovo.url_site}
                onChange={(e) => setFormNovo((p) => ({ ...p, url_site: e.target.value }))}
                placeholder="https://liaarruda.com.br"
                className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Apenas este domínio (e `localhost` durante desenvolvimento) poderá enviar eventos ao painel.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Vincular ao cliente
                </label>
                <select
                  value={formNovo.cliente_id}
                  onChange={(e) => setFormNovo((p) => ({ ...p, cliente_id: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">Sem vínculo específico</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  WhatsApp principal (opcional)
                </label>
                <input
                  type="text"
                  value={formNovo.whatsapp_numero}
                  onChange={(e) => setFormNovo((p) => ({ ...p, whatsapp_numero: e.target.value }))}
                  placeholder="5511999999999"
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-border flex items-center justify-end gap-2 bg-muted/30">
            <button
              type="button"
              onClick={() => setNovoAberto(false)}
              className="h-9 px-4 rounded-xl border border-border bg-card hover:bg-accent text-xs font-semibold text-foreground cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvandoNovo}
              className="h-9 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {salvandoNovo ? 'Criando…' : 'Criar site e gerar script'}
            </button>
          </div>
        </form>
      </DialogShell>

      {/* MODAL 2: INSTALAÇÃO DO SCRIPT & API DO BLOG */}
      <DialogShell
        open={!!siteInstalacao}
        onRequestClose={() => setSiteInstalacao(null)}
        aria-label="Código de instalação do site"
        className="w-full sm:max-w-2xl"
      >
        {siteInstalacao && (() => {
          const scriptTag = `<script src="${origin}/api/sites/sdk.js" data-site-key="${siteInstalacao.site_key}" defer></script>`;
          const apiUrl = `${origin}/api/sites/public/${siteInstalacao.site_key}`;
          const linkPainel = `${origin}/painel-site/${siteInstalacao.token_painel}`;

          return (
            <div className="flex flex-col max-h-[88dvh] min-w-0">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="text-base font-semibold text-foreground">
                  Instalação rápida · {siteInstalacao.nome}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Cole o código abaixo antes do fechamento do `&lt;/head&gt;` ou `&lt;/body&gt;` em qualquer site.
                </p>
              </div>

              <div className="p-5 space-y-5 overflow-y-auto min-w-0 text-sm">
                {/* Passo 1: Script 1 linha */}
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      1. Script Universal (Analytics + Mapa de Calor + Prévia ao Vivo)
                    </span>
                    <button
                      type="button"
                      onClick={() => void copiarTexto('sdk-snippet', scriptTag, 'Script copiado!')}
                      className="h-7 px-2.5 rounded-lg border border-border bg-card hover:bg-accent text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiadoId === 'sdk-snippet' ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      <span>Copiar</span>
                    </button>
                  </div>
                  <pre className="rounded-xl border border-border bg-muted/60 p-3 text-xs font-mono text-foreground overflow-x-auto max-w-full whitespace-pre-wrap break-all">
                    {scriptTag}
                  </pre>
                  <p className="text-xs text-muted-foreground">
                    Assim que instalado, ele já detecta cliques em links de `wa.me` / `whatsapp.com`, filtra robôs, mede até onde rolam as `&lt;section&gt;` e aplica textos/fotos editados pelo cliente.
                  </p>
                </div>

                {/* Passo 2: Atributos opcionais para nomear seções e campos editáveis */}
                <div className="space-y-2 min-w-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary block">
                    2. Atributos HTML Opcionais (Edição ao Vivo & Seções Nomeadas)
                  </span>
                  <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2 text-xs text-muted-foreground">
                    <p>
                      • <code className="text-foreground font-mono">data-gens-section=&quot;Planos&quot;</code> em cada `&lt;section&gt;` define o nome amigável que aparece em <strong>Até onde rolam</strong>.
                    </p>
                    <p>
                      • <code className="text-foreground font-mono">data-gens-whatsapp=&quot;Botão do topo&quot;</code> nomeia cada botão para o ranking de cliques no WhatsApp e troca número + mensagem automaticamente.
                    </p>
                    <p>
                      • <code className="text-foreground font-mono">data-gens-field=&quot;textos.headline&quot;</code> (ou `textos.subheadline`, `textos.ctaPrincipal`, `sobre.titulo`, `sobre.bio`) sincroniza textos em 0ms no editor ao vivo.
                    </p>
                    <p>
                      • <code className="text-foreground font-mono">data-gens-img=&quot;hero&quot;</code> em tags `&lt;img&gt;` permite que o cliente troque fotos direto pelo painel.
                    </p>
                  </div>
                </div>

                {/* Passo 3: Endpoint JSON Público para Blog e SSR */}
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      3. API Pública JSON (Posts do Blog & SEO)
                    </span>
                    <button
                      type="button"
                      onClick={() => void copiarTexto('api-endpoint', apiUrl, 'Endpoint da API copiado!')}
                      className="h-7 px-2.5 rounded-lg border border-border bg-card hover:bg-accent text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiadoId === 'api-endpoint' ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      <span>Copiar URL</span>
                    </button>
                  </div>
                  <pre className="rounded-xl border border-border bg-muted/60 p-3 text-xs font-mono text-foreground overflow-x-auto max-w-full break-all">
{`GET ${apiUrl}
GET ${apiUrl}/posts/[slug]`}
                  </pre>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-border flex flex-wrap items-center justify-between gap-2 bg-muted/30">
                <a
                  href={linkPainel}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-xl border border-border bg-card hover:bg-accent text-xs font-semibold text-foreground inline-flex items-center gap-1.5"
                >
                  <span>Abrir painel do cliente</span>
                  <ExternalLink className="size-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setSiteInstalacao(null)}
                  className="h-9 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold cursor-pointer"
                >
                  Concluído
                </button>
              </div>
            </div>
          );
        })()}
      </DialogShell>

      {/* MODAL 3: CONFIGURAÇÕES DO SITE / PIN / EXCLUIR */}
      <DialogShell
        open={!!siteConfig}
        onRequestClose={() => setSiteConfig(null)}
        aria-label="Configurações do site"
        className="w-full sm:max-w-lg"
      >
        {siteConfig && (
          <form onSubmit={handleSalvarConfig} className="flex flex-col max-h-[88dvh] min-w-0">
            <div className="px-5 py-4 border-b border-border">
              <h3 className="text-base font-semibold text-foreground">
                Configurações · {siteConfig.nome}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Gerencie domínios autorizados, PIN de proteção do cliente e status da coleta.
              </p>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto min-w-0">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Nome do site
                </label>
                <input
                  type="text"
                  required
                  value={formConfig.nome}
                  onChange={(e) => setFormConfig((p) => ({ ...p, nome: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  URL principal do site
                </label>
                <input
                  type="text"
                  required
                  value={formConfig.url_site}
                  onChange={(e) => setFormConfig((p) => ({ ...p, url_site: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    Cliente vinculado
                  </label>
                  <select
                    value={formConfig.cliente_id}
                    onChange={(e) => setFormConfig((p) => ({ ...p, cliente_id: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground"
                  >
                    <option value="">Sem vínculo</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    PIN de acesso (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    value={formConfig.pin_acesso}
                    onChange={(e) => setFormConfig((p) => ({ ...p, pin_acesso: e.target.value }))}
                    placeholder="Sem PIN (acesso direto)"
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Domínios autorizados (separados por vírgula)
                </label>
                <input
                  type="text"
                  value={formConfig.dominiosExtras}
                  onChange={(e) => setFormConfig((p) => ({ ...p, dominiosExtras: e.target.value }))}
                  placeholder="liaarruda.com.br, preview.pages.dev"
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm text-foreground"
                />
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-foreground">Coleta de visitas e mapa de calor ativa</div>
                  <div className="text-[11px] text-muted-foreground">
                    Desative temporariamente se o site estiver em manutenção.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={formConfig.ativo}
                  onChange={(e) => setFormConfig((p) => ({ ...p, ativo: e.target.checked }))}
                  className="size-4 accent-primary"
                />
              </label>

              <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleRegenerarLink()}
                  disabled={salvandoConfig}
                  className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-accent text-xs font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Trocar link secreto</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleExcluirSite()}
                  disabled={salvandoConfig}
                  className="h-9 px-3 rounded-xl border border-destructive/30 bg-destructive/10 hover:bg-destructive/20 text-xs font-semibold text-destructive inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                  <span>Excluir site</span>
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-border flex items-center justify-end gap-2 bg-muted/30">
              <button
                type="button"
                onClick={() => setSiteConfig(null)}
                className="h-9 px-4 rounded-xl border border-border bg-card hover:bg-accent text-xs font-semibold text-foreground cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoConfig}
                className="h-9 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {salvandoConfig ? 'Salvando…' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        )}
      </DialogShell>
    </div>
  );
}
export default SitesTab;
