import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import PainelSiteClient from './painel-site-client';

interface PageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;

  const { data: site } = await supabase
    .from('cliente_sites')
    .select('nome')
    .eq('token_painel', token)
    .maybeSingle();

  const nome = site?.nome || 'Painel do Site';

  return {
    title: `${nome} — Painel do Site | Agência GENS`,
    description:
      'Acompanhe visitas, cliques no WhatsApp, mapa de calor, posts do blog e edite seu site de forma simples.',
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: PageProps) {
  const { token } = await params;
  return <PainelSiteClient token={token} />;
}
