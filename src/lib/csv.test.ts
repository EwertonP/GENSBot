import { describe, it, expect } from 'vitest';
import { celulaCsv, gerarCsv, dataBR, dataHoraBR } from './csv';
import { csvDaAudiencia, type ContatoCsv } from './audiencia-csv';

const contato = (o: Partial<ContatoCsv> = {}): ContatoCsv => ({
  instagram_id: '111', name: 'Ana', username: 'ana', email: 'a@x.com', phone: '+5581999998888', notes: null,
  tags: ['quente', 'vip'], flow_state: { cargo: 'Dra.', cidade_atual: 'Recife', _capture: 'x' },
  last_response_at: '2026-10-02T15:00:00Z', first_contact_at: '2026-10-01T12:00:00Z', origem: { name: 'Guia' }, ...o,
});

describe('csv', () => {
  it('escapa aspas e neutraliza fórmulas, mas mantém números e telefones', () => {
    expect(celulaCsv('disse "oi"')).toBe('"disse ""oi"""');
    expect(celulaCsv('=SOMA(A1)')).toBe(`"'=SOMA(A1)"`);
    expect(celulaCsv('@maria')).toBe(`"'@maria"`);
    expect(celulaCsv('+55 81 99999-8888')).toBe('"+55 81 99999-8888"');
    expect(celulaCsv('-12,50')).toBe('"-12,50"');
    expect(celulaCsv(null)).toBe('""');
  });

  it('usa ; e CRLF, e preserva quebra de linha dentro da célula', () => {
    const csv = gerarCsv([{ titulo: 'A', valor: (x: string) => x }, { titulo: 'B', valor: () => 'l1\nl2' }], ['v']);
    expect(csv).toBe('"A";"B"\r\n"v";"l1\nl2"');
  });

  it('datas no horário de Recife', () => {
    expect(dataBR('2026-10-02T01:30:00Z')).toBe('01/10/2026');
    expect(dataHoraBR('2026-10-01T12:00:00Z')).toMatch(/^01\/10\/2026,? 09:00$/);
    expect(dataBR(null)).toBe('');
  });
});

describe('csvDaAudiencia', () => {
  it('colunas na ordem: dados fixos, respostas, observações, datas, id', () => {
    const [cab, linha] = csvDaAudiencia([contato()]).split('\r\n');
    expect(cab).toBe(
      '"Nome";"Instagram";"E-mail";"Telefone";"Origem (automação)";"Tags";"Resposta: Cargo";"Resposta: Cidade atual";"Observações";"Primeiro contato";"Última interação";"ID do Instagram"'
    );
    expect(linha).toContain('"(81) 99999-8888"');
    expect(linha).toContain('"quente, vip"');
    expect(linha).toContain('"Dra.";"Recife"');
  });

  it('resposta chamada "email" não sobrescreve a coluna fixa', () => {
    const csv = csvDaAudiencia([contato({ flow_state: { email: 'outro@x.com' } })]);
    expect(csv.split('\r\n')[1]).toContain('"a@x.com"');
    expect(csv.split('\r\n')[0]).toContain('"Resposta: Email"');
  });

  it('username igual ao id do Instagram não vira @', () => {
    expect(csvDaAudiencia([contato({ username: '111' })]).split('\r\n')[1].startsWith('"Ana";"";')).toBe(true);
  });
});
