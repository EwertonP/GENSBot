'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Flame, AlertTriangle } from 'lucide-react';
import type { DispositivoSite, PontoCalor } from '@/lib/sites/types';

interface HeatmapCanvasViewerProps {
  urlSite: string;
  device: DispositivoSite;
  pontos: PontoCalor[];
  totalCliques: number;
  rageClicks: number;
}

export function HeatmapCanvasViewer({
  urlSite,
  device,
  pontos,
  totalCliques,
  rageClicks,
}: HeatmapCanvasViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [docMetrics, setDocMetrics] = useState({
    docHeight: 2400,
    viewportHeight: 680,
    scrollY: 0,
  });

  useEffect(() => {
    function onMsg(ev: MessageEvent) {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'GENS_DOC_METRICS') {
        setDocMetrics({
          docHeight: Math.max(Number(ev.data.docHeight) || 2400, 600),
          viewportHeight: Math.max(Number(ev.data.viewportHeight) || 680, 320),
          scrollY: Math.max(Number(ev.data.scrollY) || 0, 0),
        });
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const w = container.clientWidth || 640;
    const h = container.clientHeight || 520;
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    if (pontos.length === 0) return;

    const maxPeso = Math.max(1, ...pontos.map((p) => p.peso));
    const escalaAltura = docMetrics.docHeight * (h / Math.max(docMetrics.viewportHeight, 1));
    const offsetScroll = docMetrics.scrollY * (h / Math.max(docMetrics.viewportHeight, 1));

    for (const p of pontos) {
      const cx = (p.x / 100) * w;
      const cyDoc = (p.y / 100) * escalaAltura;
      const cy = cyDoc - offsetScroll;

      if (cy < -60 || cy > h + 60) continue;

      const intensidade = Math.min(1, 0.35 + (p.peso / maxPeso) * 0.65);
      const raio = device === 'mobile' ? 26 : 34;

      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, raio);
      if (p.rage) {
        grad.addColorStop(0, `rgba(220, 38, 38, ${Math.min(0.95, intensidade + 0.15)})`);
        grad.addColorStop(0.45, `rgba(249, 115, 22, ${intensidade * 0.65})`);
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      } else {
        grad.addColorStop(0, `rgba(239, 68, 68, ${intensidade * 0.85})`);
        grad.addColorStop(0.45, `rgba(245, 158, 11, ${intensidade * 0.55})`);
        grad.addColorStop(0.8, `rgba(250, 204, 21, ${intensidade * 0.25})`);
        grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, raio, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [pontos, device, docMetrics]);

  const previewSrc = (() => {
    try {
      const u = new URL(urlSite);
      u.searchParams.set('gens_heatmap', '1');
      return u.toString();
    } catch {
      return urlSite;
    }
  })();

  return (
    <div className="rounded-2xl border border-border bg-card p-4 flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-bold text-foreground">
            <Flame className="w-4 h-4 text-orange-500 shrink-0" />
            <span>
              {totalCliques} {totalCliques === 1 ? 'clique' : 'cliques'} no{' '}
              {device === 'desktop' ? 'computador' : 'celular'}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Role dentro da página para ver as outras partes. Quanto mais vermelho, mais cliques.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {rageClicks > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              {rageClicks} de frustração
            </span>
          )}
          <a
            href={urlSite}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <span>Abrir site</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <div className="w-full flex justify-center bg-muted/40 rounded-xl p-2 sm:p-3 border border-border/70 overflow-hidden">
        <div
          ref={containerRef}
          className={`relative bg-white rounded-xl overflow-hidden shadow-md border border-border transition-all ${
            device === 'mobile' ? 'w-full max-w-[375px] h-[560px]' : 'w-full h-[540px]'
          }`}
        >
          <iframe
            src={previewSrc}
            title="Prévia com mapa de calor"
            className="w-full h-full border-0"
          />
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
          />
        </div>
      </div>
    </div>
  );
}
