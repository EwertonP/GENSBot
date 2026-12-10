/**
 * CSV pronto para abrir no Excel/Sheets em português: separador ";" (o Excel pt-BR
 * não separa colunas por vírgula), BOM UTF-8 para os acentos, linhas CRLF e toda
 * célula entre aspas. Puro: roda no servidor e no navegador.
 */
export interface ColunaCsv<T> {
  titulo: string;
  valor: (item: T) => unknown;
}

const SEPARADOR = ';';
const NUMERICO = /^[+-]?\d[\d.,\s()-]*$/;

/** Uma célula segura: aspas escapadas, quebras de linha preservadas e sem fórmula executável (=, @, +x, -x). */
export function celulaCsv(valor: unknown): string {
  let texto = String(valor ?? '');
  if (/^[=+\-@\t\r]/.test(texto) && !NUMERICO.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}

export function gerarCsv<T>(colunas: ColunaCsv<T>[], itens: T[]): string {
  const linhas = [colunas.map((c) => celulaCsv(c.titulo)).join(SEPARADOR)];
  for (const item of itens) linhas.push(colunas.map((c) => celulaCsv(c.valor(item))).join(SEPARADOR));
  return linhas.join('\r\n');
}

const FUSO = 'America/Recife';

/** "01/10/2026 14:32" no horário da agência, igual no navegador e no servidor. */
export function dataHoraBR(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** "01/10/2026". */
export function dataBR(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Dispara o download no navegador (com BOM para os acentos abrirem certos). */
export function baixarCsv(nomeArquivo: string, csv: string) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
