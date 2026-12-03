import crypto from 'crypto';

const BOT_UA_REGEX =
  /bot|crawler|spider|crawling|slurp|mediapartners|adsbot|bingpreview|facebookexternalhit|meta-externalagent|whatsapp|telegrambot|discordbot|slackbot|linkedinbot|twitterbot|applebot|yandex|baiduspider|duckduckbot|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|perplexitybot|ccbot|headlesschrome|phantomjs|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|curl\/|wget\/|python-requests|axios\/|go-http-client|node-fetch/i;

/**
 * Retorna true quando o User-Agent pertence a robôs, buscadores, crawlers de
 * prévia de link (WhatsApp/Meta) ou ferramentas automatizadas (Lighthouse/Uptime).
 */
export function ehRoboOuBuscador(userAgent: string | null | undefined): boolean {
  if (!userAgent || !userAgent.trim()) return true;
  const ua = userAgent.trim();
  if (ua.length < 12) return true;
  return BOT_UA_REGEX.test(ua);
}

export function detectarDispositivo(
  userAgent: string | null | undefined,
  larguraTela?: number | null
): 'desktop' | 'mobile' {
  if (typeof larguraTela === 'number' && larguraTela > 0) {
    return larguraTela < 768 ? 'mobile' : 'desktop';
  }
  if (!userAgent) return 'desktop';
  return /android|iphone|ipod|iemobile|blackberry|opera mini|mobile/i.test(userAgent)
    ? 'mobile'
    : 'desktop';
}

/**
 * Gera um hash anônimo diário sem armazenar IP nem instalar cookies no navegador.
 * Na virada do dia (UTC-3), o sal da data muda automaticamente — compatível com LGPD.
 */
export function gerarSessionHashAnonimo(params: {
  siteId: string;
  ip: string | null;
  userAgent: string | null;
  clientSessionHint?: string | null;
  agora?: Date;
}): string {
  const dataRef = (params.agora ?? new Date()).toISOString().slice(0, 10);
  const semente = params.clientSessionHint?.trim()
    ? `${params.siteId}:${dataRef}:${params.clientSessionHint.trim().slice(0, 64)}`
    : `${params.siteId}:${dataRef}:${params.ip || '0.0.0.0'}:${params.userAgent || 'ua'}`;

  return crypto.createHash('sha256').update(semente).digest('hex').slice(0, 20);
}
