-- Sócio + master único.
--
-- 1. membros.socio: marca o colaborador que é sócio da agência. Sócio continua com
--    papel 'membro' (só vê os clientes de membro_clientes); a marca só libera
--    publicar/agendar/mídia pelo MCP nesses clientes.
-- 2. Os dois outros masters (João e Marcolino) viram sócios. Para ninguém perder
--    tudo de repente, cada um recebe TODOS os clientes, menos os exclusivos do
--    fundador (lista abaixo, a ser preenchida antes de aplicar).
-- 3. Índice único: só pode existir um master por agência.
--
-- ANTES DE APLICAR: preencher v_exclusivos com os nomes dos clientes só do fundador.

alter table public.membros add column if not exists socio boolean not null default false;

do $$
declare
  -- clientes que só o fundador enxerga (nome exato em public.clientes)
  v_exclusivos text[] := array[]::text[];
  v_fundador uuid;
begin
  select id into v_fundador from public.membros
    where papel = 'master' and nome = 'Ewerton Phillipe';
  if v_fundador is null then
    raise exception 'Fundador (Ewerton Phillipe) não encontrado entre os masters.';
  end if;

  -- Rebaixa os demais masters para sócios.
  update public.membros
    set papel = 'membro', socio = true
    where papel = 'master' and id <> v_fundador;

  -- Libera todos os clientes, menos os exclusivos do fundador.
  insert into public.membro_clientes (membro_id, cliente_id, agencia_id)
  select m.id, c.id, c.agencia_id
  from public.membros m
  join public.clientes c on c.agencia_id = m.agencia_id
  where m.socio and m.papel = 'membro'
    and not (c.nome = any (v_exclusivos))
  on conflict do nothing;
end
$$;

create unique index if not exists membros_master_unico_idx
  on public.membros (agencia_id) where papel = 'master';
