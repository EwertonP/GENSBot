/** CSV da Audiência: o mesmo arquivo na tela e no MCP. Colunas fixas, depois uma por resposta, depois o histórico. */
import { gerarCsv, dataHoraBR, type ColunaCsv } from './csv';
import { formatPhone, respostasDe } from './contact-format';

export interface ContatoCsv {
  instagram_id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  tags: string[] | null;
  flow_state?: unknown;
  last_response_at: string | null;
  first_contact_at: string | null;
  origem?: { name: string | null } | null;
}

/** "cargo_atual" → "Resposta: Cargo atual". */
function tituloResposta(chave: string) {
  const t = chave.replace(/[_-]+/g, ' ').trim();
  return `Resposta: ${t.charAt(0).toUpperCase()}${t.slice(1)}`;
}

export function csvDaAudiencia(contatos: ContatoCsv[]): string {
  const respostas = contatos.map((c) => respostasDe(c.flow_state));
  const campos = Array.from(new Set(respostas.flatMap((r) => Object.keys(r)))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const idx = new Map(contatos.map((c, i) => [c, i]));
  const colunas: ColunaCsv<ContatoCsv>[] = [
    { titulo: 'Nome', valor: (c) => c.name },
    { titulo: 'Instagram', valor: (c) => (c.username && c.username !== c.instagram_id ? `@${c.username}` : '') },
    { titulo: 'E-mail', valor: (c) => c.email },
    { titulo: 'Telefone', valor: (c) => formatPhone(c.phone) },
    { titulo: 'Origem (automação)', valor: (c) => c.origem?.name },
    { titulo: 'Tags', valor: (c) => (c.tags || []).join(', ') },
    ...campos.map((campo) => ({ titulo: tituloResposta(campo), valor: (c: ContatoCsv) => respostas[idx.get(c)!][campo] })),
    { titulo: 'Observações', valor: (c) => c.notes },
    { titulo: 'Primeiro contato', valor: (c) => dataHoraBR(c.first_contact_at) },
    { titulo: 'Última interação', valor: (c) => dataHoraBR(c.last_response_at) },
    { titulo: 'ID do Instagram', valor: (c) => c.instagram_id },
  ];
  return gerarCsv(colunas, contatos);
}
