import { Metadata } from 'next';
import { PerfilUnidadeClient } from './client';

export const metadata: Metadata = {
  title: 'Perfil da Unidade | Contagem+',
};

export default function PerfilUnidadePage() {
  return <PerfilUnidadeClient />;
}
