export interface ChecklistSEOItem {
  id: string;
  rotulo: string;
  dica: string;
  ok: boolean;
  pontos: number;
  pontosMax: number;
}

export interface AvaliacaoSEO {
  score: number; // 0..100
  nivel: 'critico' | 'atencao' | 'bom' | 'excelente';
  proximoPasso: string;
  itens: ChecklistSEOItem[];
}

export interface EntradaAvaliacaoSEO {
  titulo: string;
  resumo: string;
  conteudoMarkdown: string;
  palavraChaveFoco?: string | null;
  imagemCapaUrl?: string | null;
  imagemCapaAlt?: string | null;
}

function normalizarTexto(s: string | null | undefined): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function contarPalavras(markdown: string): number {
  const limpo = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#>*_`~-]/g, ' ')
    .trim();
  if (!limpo) return 0;
  return limpo.split(/\s+/).filter(Boolean).length;
}

/**
 * Calcula a nota de SEO (0 a 100) em linguagem clara para o cliente e
 * devolve o "Próximo passo" prioritário para o card "Melhorar primeiro".
 */
export function avaliarSEOPost(input: EntradaAvaliacaoSEO): AvaliacaoSEO {
  const titulo = (input.titulo || '').trim();
  const resumo = (input.resumo || '').trim();
  const conteudo = (input.conteudoMarkdown || '').trim();
  const kw = normalizarTexto(input.palavraChaveFoco);

  const tituloNorm = normalizarTexto(titulo);
  const resumoNorm = normalizarTexto(resumo);
  const conteudoNorm = normalizarTexto(conteudo);

  const palavras = contarPalavras(conteudo);
  const temSubtitulos = /^#{2,3}\s+\S+/m.test(conteudo) || /<h[23][^>]*>/i.test(conteudo);
  const temLinkOuCta =
    /\[[^\]]+\]\(https?:\/\/[^)]+\)/i.test(conteudo) ||
    /<a\s+[^>]*href=/i.test(conteudo) ||
    /whatsapp|agende|fale conosco|entre em contato|clique aqui/i.test(conteudoNorm);

  const temImagemCapa = Boolean(input.imagemCapaUrl?.trim());
  const temAltCapa = Boolean(input.imagemCapaAlt?.trim() && input.imagemCapaAlt.trim().length >= 5);

  const itens: ChecklistSEOItem[] = [];

  // 1. Palavra-chave foco definida (15 pts)
  const kwOk = kw.length >= 3;
  itens.push({
    id: 'palavra_chave',
    rotulo: 'Assunto principal definido',
    dica: 'Defina o termo que seu cliente busca no Google (ex.: "ensaio de marca pessoal em São Paulo").',
    ok: kwOk,
    pontos: kwOk ? 15 : 0,
    pontosMax: 15,
  });

  // 2. Palavra-chave no título (15 pts)
  const kwNoTitulo = kwOk && tituloNorm.includes(kw);
  itens.push({
    id: 'kw_titulo',
    rotulo: 'Assunto principal aparece no título',
    dica: kwOk
      ? `Inclua "${input.palavraChaveFoco?.trim()}" logo no título do post.`
      : 'Depois de escolher o assunto principal, coloque-o no título.',
    ok: kwNoTitulo,
    pontos: kwNoTitulo ? 15 : 0,
    pontosMax: 15,
  });

  // 3. Tamanho ideal do título: 30..65 caracteres (10 pts)
  const tituloTamOk = titulo.length >= 30 && titulo.length <= 68;
  itens.push({
    id: 'titulo_tamanho',
    rotulo: 'Título com tamanho ideal para o Google (30 a 65 letras)',
    dica:
      titulo.length < 30
        ? 'Seu título está curto. Deixe-o mais específico para atrair cliques no Google.'
        : titulo.length > 68
        ? 'Seu título está longo demais e pode ser cortado no Google. Enxugue um pouco.'
        : 'Tamanho ótimo para aparecer inteiro na busca.',
    ok: tituloTamOk,
    pontos: tituloTamOk ? 10 : titulo.length >= 15 ? 5 : 0,
    pontosMax: 10,
  });

  // 4. Resumo do Google / Meta Description (20 pts: 15 tamanho + 5 kw)
  const resumoTamOk = resumo.length >= 90 && resumo.length <= 165;
  const kwNoResumo = kwOk && resumoNorm.includes(kw);
  const pontosResumo = (resumoTamOk ? 15 : resumo.length >= 40 ? 8 : 0) + (kwNoResumo ? 5 : 0);
  itens.push({
    id: 'resumo_google',
    rotulo: 'Resumo para o Google convidativo (90 a 160 letras)',
    dica: !resumo
      ? 'Escreva um resumo curto explicando o que a pessoa ganha ao ler este post.'
      : !resumoTamOk
      ? 'Ajuste o resumo para ficar entre 90 e 160 letras (nem curto demais, nem cortado).'
      : !kwNoResumo && kwOk
      ? `Cite "${input.palavraChaveFoco?.trim()}" também dentro do resumo.`
      : 'Resumo bem calibrado para resultados de busca.',
    ok: resumoTamOk && (!kwOk || kwNoResumo),
    pontos: pontosResumo,
    pontosMax: 20,
  });

  // 5. Profundidade do texto (15 pts)
  const pontosTexto = palavras >= 500 ? 15 : palavras >= 300 ? 11 : palavras >= 150 ? 5 : 0;
  itens.push({
    id: 'tamanho_texto',
    rotulo: `Texto completo (${palavras} palavras — ideal acima de 300)`,
    dica:
      palavras < 300
        ? `Adicione mais exemplos práticos ou dúvidas comuns (faltam ~${300 - palavras} palavras para 300).`
        : 'Bom fôlego de leitura para ranquear no Google.',
    ok: palavras >= 300,
    pontos: pontosTexto,
    pontosMax: 15,
  });

  // 6. Subtítulos organizando a leitura (10 pts)
  itens.push({
    id: 'subtitulos',
    rotulo: 'Texto dividido com subtítulos (##)',
    dica: 'Quebre o texto em blocos usando subtítulos (##) para facilitar a leitura no celular.',
    ok: temSubtitulos,
    pontos: temSubtitulos ? 10 : 0,
    pontosMax: 10,
  });

  // 7. Imagem de capa + descrição para acessibilidade/Google Imagens (10 pts)
  const pontosImg = (temImagemCapa ? 5 : 0) + (temImagemCapa && temAltCapa ? 5 : 0);
  itens.push({
    id: 'imagem_capa',
    rotulo: 'Foto de capa com descrição para o Google',
    dica: !temImagemCapa
      ? 'Escolha uma foto de capa para ilustrar o post quando compartilhado no WhatsApp e Google.'
      : 'Descreva em uma frase o que aparece na foto de capa (ajuda no Google Imagens).',
    ok: temImagemCapa && temAltCapa,
    pontos: pontosImg,
    pontosMax: 10,
  });

  // 8. Convite para ação / link no texto (5 pts)
  const kwNoCorpo = !kwOk || conteudoNorm.includes(kw);
  const okFinal = temLinkOuCta && kwNoCorpo;
  itens.push({
    id: 'cta_link',
    rotulo: 'Convite para o próximo passo no final do texto',
    dica: !kwNoCorpo
      ? `Use "${input.palavraChaveFoco?.trim()}" naturalmente ao longo do texto.`
      : 'Termine convidando o leitor para chamar no WhatsApp ou conhecer seu trabalho.',
    ok: okFinal,
    pontos: okFinal ? 5 : 0,
    pontosMax: 5,
  });

  const score = Math.min(
    100,
    Math.max(
      0,
      itens.reduce((acc, it) => acc + it.pontos, 0)
    )
  );

  const nivel: AvaliacaoSEO['nivel'] =
    score >= 80 ? 'excelente' : score >= 60 ? 'bom' : score >= 40 ? 'atencao' : 'critico';

  const primeiroPendente = itens
    .filter((i) => !i.ok)
    .sort((a, b) => b.pontosMax - b.pontos - (a.pontosMax - a.pontos))[0];

  const proximoPasso = primeiroPendente
    ? primeiroPendente.dica
    : 'Tudo redondo! Este post está bem otimizado para aparecer nas buscas.';

  return { score, nivel, proximoPasso, itens };
}
