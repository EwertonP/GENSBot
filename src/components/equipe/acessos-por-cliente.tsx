'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface MembroAcesso {
  id: string;
  nome: string;
  ativo: boolean;
  papel: 'master' | 'membro';
  clientes_ids?: string[];
}
interface ClienteAcesso {
  id: string;
  nome: string;
  ativo: boolean;
}

/** Visão por cliente: quem, além do master, enxerga cada cliente. Edição é pelo cadastro de cada membro. */
export function AcessosPorCliente({ membros, clientes }: { membros: MembroAcesso[]; clientes: ClienteAcesso[] }) {
  const ativos = clientes.filter((c) => c.ativo);
  if (ativos.length === 0) return null;
  const equipe = membros.filter((m) => m.ativo && m.papel !== 'master');

  return (
    <Card className="p-5 rounded-2xl flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-bold font-display text-foreground">Acesso por cliente</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Quem enxerga cada cliente, além do master. Para mudar, edite o membro e marque os clientes dele.
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-border/60">
        {ativos.map((c) => {
          const quem = equipe.filter((m) => m.clientes_ids?.includes(c.id));
          return (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm font-medium text-foreground truncate">{c.nome}</span>
              {quem.length === 0 ? (
                <Badge variant="muted" className="text-[11px] shrink-0">Só o master</Badge>
              ) : (
                <span className="flex flex-wrap justify-end gap-1">
                  {quem.map((m) => (
                    <Badge key={m.id} variant="brand" className="text-[11px]">{m.nome.split(' ')[0]}</Badge>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
