import { NextResponse } from 'next/server';
import { getContextoAgencia, respostaErro, salvarVinculosClientes, traduzirErroBanco } from '@/lib/clientes-server';
import { supabase as serviceSupabase } from '@/lib/supabase';
import { idsResponsaveis } from '@/lib/conteudo';

export interface MembroEquipe {
  id: string;
  agencia_id: string;
  nome: string;
  email: string;
  papel: 'master' | 'membro';
  socio?: boolean;
  ativo: boolean;
  cargo: string | null;
  setor?: string | null;
  modulos_permitidos?: string[];
  data_nascimento?: string | null;
  data_inicio?: string | null;
  foto_url: string | null;
  criado_em: string;
  total_demandas?: number;
  clientes_ids?: string[];
}

export async function GET() {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const { supabase, membro } = auth.ctx;

  // Busca todos os membros da equipe interna da agência (exclui acessos externos de clientes)
  let { data: membros, error } = await supabase
    .from('membros')
    .select('*')
    .eq('agencia_id', membro.agencia_id)
    .neq('papel', 'cliente')
    .order('criado_em', { ascending: true });

  // Fallback seguro via serviceSupabase se RLS ou cache falharem
  if ((error || !membros || membros.length === 0) && membro?.agencia_id) {
    const { data: fbMembros, error: fbError } = await serviceSupabase
      .from('membros')
      .select('*')
      .eq('agencia_id', membro.agencia_id)
      .neq('papel', 'cliente')
      .order('criado_em', { ascending: true });

    if (!fbError && fbMembros) {
      membros = fbMembros;
      error = null;
    }
  }

  // Degradação elegante: devolve ao menos o próprio membro para a interface e os seletores não quebrarem
  if (!membros || membros.length === 0) {
    membros = [membro as any];
    error = null;
  }

  if (error) {
    return traduzirErroBanco(error, 'GET /api/equipe');
  }

  // Busca contagem de demandas ativas sob responsabilidade
  const { data: vinculos } = await supabase
    .from('membro_clientes')
    .select('membro_id, cliente_id')
    .eq('agencia_id', membro.agencia_id);
  const clientesPorMembro: Record<string, string[]> = {};
  for (const v of vinculos ?? []) {
    (clientesPorMembro[v.membro_id] ??= []).push(v.cliente_id);
  }

  const { data: demandas } = await supabase
    .from('conteudo_items')
    .select('responsavel_id, co_responsaveis_ids')
    .eq('agencia_id', membro.agencia_id)
    .not('status', 'in', '("publicado")');

  const contagemDemandas: Record<string, number> = {};
  if (demandas) {
    for (const d of demandas) {
      // Conta a demanda para cada responsável (principal e co-responsáveis).
      for (const id of idsResponsaveis(d)) {
        contagemDemandas[id] = (contagemDemandas[id] || 0) + 1;
      }
    }
  }

  const membrosFormatados: MembroEquipe[] = (membros || []).map((m: any) => ({
    ...m,
    total_demandas: contagemDemandas[m.id] || 0,
    clientes_ids: clientesPorMembro[m.id] || [],
  }));

  // Garante que o usuário logado está presente na lista caso ainda não conste
  if (membro && !membrosFormatados.some((m) => m.id === membro.id)) {
    membrosFormatados.unshift({
      id: membro.id,
      agencia_id: membro.agencia_id,
      nome: membro.nome || auth.ctx.user.email?.split('@')[0] || 'Eu',
      email: auth.ctx.user.email || '',
      papel: membro.papel === 'master' ? 'master' : 'membro',
      cargo: membro.cargo || null,
      ativo: true,
      criado_em: new Date().toISOString(),
      foto_url: membro.foto_url || null,
      total_demandas: contagemDemandas[membro.id] || 0,
      clientes_ids: clientesPorMembro[membro.id] || [],
    });
  }

  return NextResponse.json({ membros: membrosFormatados });
}

export async function POST(req: Request) {
  const auth = await getContextoAgencia();
  if (!auth.ok) return auth.response;
  const { membro } = auth.ctx;

  if (membro.papel !== 'master') {
    return respostaErro('Apenas administradores/sócios masters podem convidar membros.', 403);
  }

  try {
    const body = await req.json();
    const {
      nome,
      email,
      socio,
      cargo,
      setor,
      modulos_permitidos,
      data_nascimento,
      data_inicio,
      password,
      clientes_ids,
    } = body;

    if (!nome?.trim() || !email?.trim()) {
      return respostaErro('Nome e e-mail são obrigatórios.', 400);
    }

    const emailLimpo = email.trim().toLowerCase();
    // Só existe um master (o fundador): convite nunca cria master nem sobrescreve um existente.
    const { data: jaExiste } = await serviceSupabase.from('membros').select('papel').eq('email', emailLimpo).maybeSingle();
    if (jaExiste?.papel === 'master') return respostaErro('Esse e-mail é do administrador da agência.', 400);
    const senhaFinal = password?.trim() || `Gens@${Math.random().toString(36).substring(2, 8).toUpperCase()}!`;

    // 1. Cria usuário no Supabase Auth usando a service role
    let userId: string;
    const { data: authUser, error: authError } = await serviceSupabase.auth.admin.createUser({
      email: emailLimpo,
      password: senhaFinal,
      email_confirm: true,
      user_metadata: { full_name: nome.trim(), nome: nome.trim() },
    });

    if (authError) {
      // Se o usuário já existe no Auth, busca o ID dele
      if (authError.message?.toLowerCase().includes('already registered') || authError.code === 'email_exists') {
        const { data: listData } = await serviceSupabase.auth.admin.listUsers({ perPage: 1000 });
        const existing = listData.users.find((u) => u.email?.toLowerCase() === emailLimpo);
        if (!existing) {
          return respostaErro('E-mail já cadastrado no sistema.', 400);
        }
        userId = existing.id;
      } else {
        return respostaErro(authError.message || 'Erro ao criar conta de autenticação.', 400);
      }
    } else {
      userId = authUser.user.id;
    }

    // 2. Insere ou atualiza na tabela membros
    const { data: membroCriado, error: membroError } = await serviceSupabase
      .from('membros')
      .upsert({
        id: userId,
        agencia_id: membro.agencia_id,
        nome: nome.trim(),
        email: emailLimpo,
        papel: 'membro',
        socio: socio === true,
        cargo: cargo?.trim() || null,
        setor: setor?.trim() || null,
        modulos_permitidos: Array.isArray(modulos_permitidos) ? modulos_permitidos : null,
        data_nascimento: data_nascimento || null,
        data_inicio: data_inicio || null,
        ativo: true,
      })
      .select('*')
      .single();

    if (membroError) {
      return traduzirErroBanco(membroError, 'POST /api/equipe upsert membro');
    }

    if (Array.isArray(clientes_ids)) {
      const vinculos = await salvarVinculosClientes(auth.ctx, membroCriado.id, clientes_ids);
      if (!vinculos.ok) return vinculos.response;
    }

    return NextResponse.json(
      {
        membro: membroCriado,
        senhaGerada: password ? undefined : senhaFinal,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return respostaErro(err.message || 'Erro ao processar solicitação.', 500);
  }
}
