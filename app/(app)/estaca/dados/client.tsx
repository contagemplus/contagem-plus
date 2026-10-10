'use client';
import React from 'react';

import { StakeSection } from '@/components/stake/management/stake-section';

export default function EstacaDadosClient() {
  return (
    <StakeSection
      title="DADOS"
      icon="bar_chart"
      introduction="Espaço para os indicadores consolidados da estaca."
      nextContent="Os dados de participação das unidades serão apresentados nesta área em uma próxima etapa."
    />
  );
}
