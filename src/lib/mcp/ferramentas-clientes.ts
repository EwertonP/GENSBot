/**
 * Ferramentas do MCP - cadastro e edição de clientes.
 *
 * Mesma validação da tela (POST /api/clientes e PATCH /api/clientes/[id]):
 * parseClienteInput + CLIENTE_FIELDS. Como aqui roda com a service role (sem RLS),
 * toda escrita filtra ctx.agenciaId à mão e os ids de membro/conta são conferidos.
 * Não existe ferramenta de apagar cliente: arquivar é `ativo: false` em editar_cliente.
 */
import { supabase as db } from '../supabase';
import { CLIENTE_FIELDS, ehUuid, parseClienteInput, type Rule } from '../clientes';
import { ErroFerramenta, exigirMaster, membroDaAgencia, type Ferramenta } from './ferramentas';
import { resolverConta } from './ferramentas-c3';
import type { ContextoMcp } from './oauth';

// Fora do MCP: o grupo de WhatsApp é salvo por membro em outra tabela (só pela tela),
// os tokens de link público são gerados pelo sistema e o vínculo de Instagram entra por `conta`.
const CAMPOS_FORA = new Set([
  'whatsapp_grupo_id',
  'whatsapp_notificar_agendamento',
  'token_aprovacao_mes',
  'token_estrategia',
  'token_portal',
  'instagram_account_id',
]);

function schemaDoCampo(rule: Rule): Record<string, unknown> {
  switch (rule.kind) {
    case 'text':
      return { type: ['string', 'null'], maxLength: rule.max };
    case 'int':
      return { type: ['integer', 'null'], minimum: rule.min, maximum: rule.max };
    case 'money':
      return { type: ['number', 'null'], maximum: rule.max };
    case 'color':
      return { type: ['string', 'null'], description: 'Hex #RRGGBB.' };
    case 'date':
      return { type: ['string', 'null'], description: 'AAAA-MM-DD.' };
    case 'uuid':
      return { type: ['string', 'null'], description: 'id de membro (listar_membros).' };
    case 'bool':
      return { type: 'boolean' };
    case 'json':
      return {};
  }
}

export const PROPRIEDADES_CLIENTE: Record<string, Record<string, unknown>> = Object.fromEntries(
  Object.entries(CLIENTE_FIELDS)
    .filter(([k]) => !CAMPOS_FORA.has(k))
    .map(([k, rule]) => [k, schemaDoCampo(rule)])
);

const PROP_CONTA = {
  type: ['string', 'null'],
  description: '@ do Instagram conectado (listar_contas_instagram) para vincular ao cliente. null desvincula.',
};

function erroBanco(error: { code?: string; message: string }): never {
  if (error.code === '23505') throw new ErroFerramenta('Essa conta de Instagram já está vinculada a outro cliente.');
  if (error.code === '23503') throw new ErroFerramenta('Referência inválida: o responsável vinculado não existe.');
  if (error.code === '23514') throw new ErroFerramenta('Algum valor está fora do permitido.');
  console.error('MCP clientes:', error.code, error.message);
  throw new ErroFerramenta('Não foi possível salvar o cliente.');
}

/** Valida como a tela e confere, na agência, responsáveis e conta de Instagram. */
async function prepararDados(args: Record<string, unknown>, modo: 'criar' | 'editar', ctx: ContextoMcp) {
  const entrada = Object.fromEntries(Object.entries(args).filter(([k]) => k in PROPRIEDADES_CLIENTE));
  const temConta = 'conta' in args;
  // Em editar, só `conta` já é uma mudança válida; parseClienteInput reclamaria de corpo vazio.
  const parsed =
    modo === 'editar' && temConta && Object.keys(entrada).length === 0
      ? { ok: true as const, data: {} as Record<string, unknown> }
      : parseClienteInput(entrada, modo);
  if (!parsed.ok) throw new ErroFerramenta(parsed.error);
  const dados = parsed.data;

  for (const campo of ['responsavel_venda_id', 'responsavel_fixo_id']) {
    const id = dados[campo];
    if (typeof id === 'string') await membroDaAgencia(ctx, id, campo);
  }

  if (temConta) {
    if (args.conta === null || args.conta === '') {
      dados.instagram_account_id = null;
    } else if (typeof args.conta === 'string') {
      const conta = await resolverConta(ctx, args.conta);
      dados.instagram_account_id = conta.id;
      // Como na tela: sem foto informada, herda a foto do perfil do Instagram.
      if (!dados.foto_url) {
        const { data: perfil } = await db.from('instagram_accounts').select('profile_picture_url').eq('id', conta.id).maybeSingle();
        if (perfil?.profile_picture_url) dados.foto_url = perfil.profile_picture_url;
      }
    } else {
      throw new ErroFerramenta('"conta" precisa ser o @ do Instagram ou null.');
    }
  }
  return dados;
}

export const FERRAMENTAS_CLIENTES: Ferramenta[] = [
  {
    name: 'criar_cliente',
    title: 'Cadastrar cliente',
    description:
      'Cadastra um cliente na agência (só master). Mesmos campos e validação da tela de clientes; só "nome" é obrigatório. Para vincular o Instagram, passe "conta" com o @ (listar_contas_instagram). Responsáveis são ids de listar_membros. Devolve o cliente criado.',
    inputSchema: {
      type: 'object',
      properties: { ...PROPRIEDADES_CLIENTE, conta: PROP_CONTA },
      required: ['nome'],
      additionalProperties: false,
    },
    somenteLeitura: false,
    async executar(args, ctx) {
      exigirMaster(ctx, 'cadastrar clientes');
      const dados = await prepararDados(args, 'criar', ctx);
      const { data, error } = await db
        .from('clientes')
        .insert({ ...dados, agencia_id: ctx.agenciaId })
        .select('*')
        .single();
      if (error) erroBanco(error);
      return { cliente: data };
    },
  },
  {
    name: 'editar_cliente',
    title: 'Editar cliente',
    description:
      'Edita a ficha de um cliente da agência (só master). Envie só os campos que mudam; os demais ficam como estão. "ativo": false arquiva e true restaura (não existe apagar). "conta" com o @ vincula o Instagram, null desvincula. Devolve o cliente atualizado.',
    inputSchema: {
      type: 'object',
      properties: {
        cliente_id: { type: 'string', description: 'id do cliente (listar_clientes).' },
        ...PROPRIEDADES_CLIENTE,
        conta: PROP_CONTA,
      },
      required: ['cliente_id'],
      additionalProperties: false,
    },
    somenteLeitura: false,
    async executar(args, ctx) {
      exigirMaster(ctx, 'editar a ficha do cliente');
      const id = typeof args.cliente_id === 'string' ? args.cliente_id : '';
      if (!ehUuid(id)) throw new ErroFerramenta('Cliente não encontrado nesta agência. Use listar_clientes.');
      const dados = await prepararDados(args, 'editar', ctx);
      const { data, error } = await db
        .from('clientes')
        .update(dados)
        .eq('id', id)
        .eq('agencia_id', ctx.agenciaId)
        .select('*')
        .maybeSingle();
      if (error) erroBanco(error);
      if (!data) throw new ErroFerramenta('Cliente não encontrado nesta agência. Use listar_clientes.');
      return { cliente: data };
    },
  },
];
