import React from 'react';
import GestaoClient from './gestao-client';

export const metadata = {
  title: 'Gestão da Estaca · Contagem+',
  description: 'Central de Gestão e Monitoramento de todas as funções do aplicativo Contagem+ para os líderes da Estaca.',
};

export default function GestaoPage() {
  return <GestaoClient />;
}
