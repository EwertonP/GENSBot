import { NextResponse } from 'next/server';
import { getContextoAgencia, respostaErro } from '@/lib/clientes-server';
import { supabase } from '@/lib/supabase';
import {
  extrairDominioLimpo,
  gerarSiteKey,
  gerarTokenPainel,
  type SiteConfigConteudo,
} from '@/lib/sites/types';

export async function GET() {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const { membro } = auth.ctx;

  const { data: sites, error } = await supabase
    .from('cliente_sites')
    .select(
      `
      *,
      cliente:clientes(id, nome, cor, foto_url)
    `
    )
    .eq('agencia_id', membro.agencia_id)
    .order('criado_em', { ascending: false });

  if (error) {
    return respostaErro(error.message, 500);
  }

  // Resumo rápido dos últimos 30 dias para os cards da agência
  const siteIds = (sites || []).map((s) => s.id);
  const resumoPorSite: Record<
    string,
    { visitas30d: number; cliquesWhatsapp30d: number; postsCount: number }
  > = {};

  if (siteIds.length > 0) {
    const desde30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [{ data: eventos }, { data: posts }] = await Promise.all([
      supabase
        .from('cliente_site_eventos')
        .select('site_id, session_hash, tipo')
        .in('site_id', siteIds)
        .in('tipo', ['pageview', 'whatsapp_click'])
        .gte('criado_em', desde30d)
        .limit(15000),
      supabase
        .from('cliente_site_posts')
        .select('site_id')
        .in('site_id', siteIds),
    ]);

    const sessoesMap = new Map<string, Set<string>>();
    const whatsMap = new Map<string, number>();
    const postsMap = new Map<string, number>();

    for (const ev of eventos || []) {
      if (ev.tipo === 'pageview') {
        if (!sessoesMap.has(ev.site_id)) sessoesMap.set(ev.site_id, new Set());
        sessoesMap.get(ev.site_id)!.add(ev.session_hash);
      } else if (ev.tipo === 'whatsapp_click') {
        whatsMap.set(ev.site_id, (whatsMap.get(ev.site_id) || 0) + 1);
      }
    }

    for (const p of posts || []) {
      postsMap.set(p.site_id, (postsMap.get(p.site_id) || 0) + 1);
    }

    for (const id of siteIds) {
      resumoPorSite[id] = {
        visitas30d: sessoesMap.get(id)?.size ?? 0,
        cliquesWhatsapp30d: whatsMap.get(id) ?? 0,
        postsCount: postsMap.get(id) ?? 0,
      };
    }
  }

  return NextResponse.json({
    sites: (sites || []).map((s) => ({
      ...s,
      metricas30d: resumoPorSite[s.id] || {
        visitas30d: 0,
        cliquesWhatsapp30d: 0,
        postsCount: 0,
      },
    })),
  });
}

export async function POST(req: Request) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const { membro } = auth.ctx;

  const body = await req.json().catch(() => ({}));
  const nome = typeof body.nome === 'string' ? body.nome.trim() : '';
  const rawUrl = typeof body.url_site === 'string' ? body.url_site.trim() : '';
  const clienteId =
    typeof body.cliente_id === 'string' && body.cliente_id.trim()
      ? body.cliente_id.trim()
      : null;
  const whatsappNumero =
    typeof body.whatsapp_numero === 'string' ? body.whatsapp_numero.trim() : '';

  if (!nome) return respostaErro('Informe o nome do site.', 400);
  if (!rawUrl) return respostaErro('Informe o endereço (URL) do site.', 400);

  const urlNormalizada = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const domPrincipal = extrairDominioLimpo(urlNormalizada);
  if (!domPrincipal) return respostaErro('URL do site inválida.', 400);

  const configInicial: SiteConfigConteudo = {
    whatsapp: {
      numero: whatsappNumero,
      mensagemPadrao: `Olá! Vim pelo site ${nome} e gostaria de saber mais.`,
    },
    seoHome: {
      titulo: nome,
      descricao: '',
    },
    textos: {
      headline: '',
      subheadline: '',
      ctaPrincipal: 'Falar no WhatsApp',
      extras: [],
    },
    fotos: [],
    planos: [],
    sobre: {
      titulo: `Sobre ${nome}`,
      bio: '',
    },
    contatos: {
      instagram: '',
      email: '',
      endereco: '',
      horarioAtendimento: '',
    },
    integracoes: {},
  };

  const { data: novo, error } = await supabase
    .from('cliente_sites')
    .insert({
      agencia_id: membro.agencia_id,
      cliente_id: clienteId,
      nome,
      url_site: urlNormalizada,
      dominios_permitidos: [domPrincipal],
      site_key: gerarSiteKey(),
      token_painel: gerarTokenPainel(),
      config_conteudo: configInicial,
      secoes_detectadas: [
        { id: 'topo', rotulo: 'Topo', ordem: 0 },
        { id: 'sobre', rotulo: 'Sobre', ordem: 1 },
        { id: 'servicos', rotulo: 'Serviços / Portfólio', ordem: 2 },
        { id: 'planos', rotulo: 'Planos', ordem: 3 },
        { id: 'depoimentos', rotulo: 'Depoimentos', ordem: 4 },
        { id: 'perguntas', rotulo: 'Perguntas', ordem: 5 },
      ],
    })
    .select('*, cliente:clientes(id, nome, cor, foto_url)')
    .single();

  if (error) {
    return respostaErro(error.message, 500);
  }

  return NextResponse.json({ site: novo }, { status: 201 });
}
