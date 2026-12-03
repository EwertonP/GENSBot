import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import {
  detectarDispositivo,
  ehRoboOuBuscador,
  gerarSessionHashAnonimo,
} from '@/lib/sites/bot-filter';
import {
  dominioPermitido,
  type SiteSecaoDetectada,
  type TipoEventoSite,
} from '@/lib/sites/types';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const TIPOS_VALIDOS = new Set<TipoEventoSite>([
  'pageview',
  'whatsapp_click',
  'click',
  'rage_click',
  'section_view',
]);

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: Request) {
  const ua = req.headers.get('user-agent');
  if (ehRoboOuBuscador(ua)) {
    return NextResponse.json({ ok: true, ignored: 'bot' }, { headers: CORS_HEADERS });
  }

  try {
    const body = await req.json();
    const siteKey = typeof body?.siteKey === 'string' ? body.siteKey.trim() : '';
    if (!siteKey) {
      return NextResponse.json(
        { error: 'siteKey ausente.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const { data: site, error: siteErr } = await supabase
      .from('cliente_sites')
      .select('id, url_site, dominios_permitidos, ativo, secoes_detectadas')
      .eq('site_key', siteKey)
      .maybeSingle();

    if (siteErr || !site || !site.ativo) {
      return NextResponse.json(
        { error: 'Site não encontrado ou inativo.' },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const origin = req.headers.get('origin');
    if (!dominioPermitido(origin, site.url_site, site.dominios_permitidos || [])) {
      return NextResponse.json(
        { error: 'Domínio não autorizado para este site.' },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      null;

    const sessionHash = gerarSessionHashAnonimo({
      siteId: site.id,
      ip,
      userAgent: ua,
      clientSessionHint: typeof body.sessionHint === 'string' ? body.sessionHint : null,
    });

    const screenWidth = typeof body.screenWidth === 'number' ? body.screenWidth : null;
    const device = detectarDispositivo(ua, screenWidth);
    const defaultPath =
      typeof body.path === 'string' && body.path.trim()
        ? body.path.trim().slice(0, 180)
        : '/';

    const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 20) : [];
    const rows = rawEvents
      .filter((ev: any) => ev && TIPOS_VALIDOS.has(ev.tipo))
      .map((ev: any) => ({
        site_id: site.id,
        session_hash: sessionHash,
        tipo: ev.tipo as TipoEventoSite,
        path: typeof ev.path === 'string' ? ev.path.slice(0, 180) : defaultPath,
        device,
        x_pct:
          typeof ev.xPct === 'number' && Number.isFinite(ev.xPct)
            ? Math.min(100, Math.max(0, ev.xPct))
            : null,
        y_pct:
          typeof ev.yPct === 'number' && Number.isFinite(ev.yPct)
            ? Math.min(100, Math.max(0, ev.yPct))
            : null,
        secao_id: typeof ev.secaoId === 'string' ? ev.secaoId.slice(0, 80) : null,
        elemento_label: typeof ev.label === 'string' ? ev.label.slice(0, 120) : null,
      }));

    if (rows.length > 0) {
      await supabase.from('cliente_site_eventos').insert(rows);
    }

    // Atualiza catálogo automático de seções da home quando enviado
    if (Array.isArray(body.secoesDetectadas) && body.secoesDetectadas.length > 0) {
      const limpas: SiteSecaoDetectada[] = body.secoesDetectadas
        .slice(0, 16)
        .filter((s: any) => s && typeof s.id === 'string' && typeof s.rotulo === 'string')
        .map((s: any, idx: number) => ({
          id: s.id.slice(0, 60),
          rotulo: s.rotulo.slice(0, 60),
          ordem: typeof s.ordem === 'number' ? s.ordem : idx,
        }));

      if (limpas.length > 0) {
        const atual = Array.isArray(site.secoes_detectadas) ? site.secoes_detectadas : [];
        if (JSON.stringify(atual) !== JSON.stringify(limpas)) {
          await supabase
            .from('cliente_sites')
            .update({ secoes_detectadas: limpas, atualizado_em: new Date().toISOString() })
            .eq('id', site.id);
        }
      }
    }

    return NextResponse.json({ ok: true, saved: rows.length }, { headers: CORS_HEADERS });
  } catch {
    return NextResponse.json(
      { error: 'Payload inválido.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
