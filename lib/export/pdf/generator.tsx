import React from 'react';
import { pdf, Font } from '@react-pdf/renderer';

// Evita tentativa do @react-pdf de carregar hyphenate/en-us em Node e preserva palavras em português
Font.registerHyphenationCallback(word => [word]);
import { UnitReportData, OrganizationReportData, ExecutiveReportData } from '../reports/types';
import type { StakeReportData } from '../reports/stake-report';
import { UnitReportPdf } from './templates/unit-report';
import { OrganizationReportPdf } from './templates/organization-report';
import { ExecutiveReportPdf } from './templates/executive-report';
import { StakeReportPdf } from './templates/stake-report';
import { SacramentalAtaPdf } from './templates/sacramental-minute-pdf';
import { SacramentalIndicatorsPdf } from './templates/sacramental-indicators-pdf';
import { SacramentalReportData } from '../sacramental-reports-data';
import { SacramentalMeetingRecord } from '@/lib/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

function triggerPdfBlobDownload(blob: Blob, finalFilename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = finalFilename;

  document.body.appendChild(link);
  link.click();

  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
}

export const generateUnitReportPdfBlob = async (data: UnitReportData): Promise<Blob> => {
  const generationDate = format(new Date(), "dd 'de' MMMM 'de' yyyy, 'às' HH:mm", { locale: ptBR });
  
  const element = <UnitReportPdf data={data} generationDate={generationDate} />;
  
  const asPdf = pdf(element);
  const blob = await asPdf.toBlob();
  
  return blob;
};

export const downloadUnitReportPdf = async (data: UnitReportData, filename?: string) => {
  const blob = await generateUnitReportPdfBlob(data);
  const safeUnitName = formatSafeUnitName(data.unitName);
  const defaultFilename = `relatorio_unidade_${safeUnitName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  triggerPdfBlobDownload(blob, filename || defaultFilename);
};

export const generateOrganizationReportPdfBlob = async (data: OrganizationReportData): Promise<Blob> => {
  const generationDate = format(new Date(), "dd 'de' MMMM 'de' yyyy, 'às' HH:mm", { locale: ptBR });
  
  const element = <OrganizationReportPdf data={data} generationDate={generationDate} />;
  
  const asPdf = pdf(element);
  const blob = await asPdf.toBlob();
  
  return blob;
};

export const downloadOrganizationReportPdf = async (data: OrganizationReportData, filename?: string) => {
  const blob = await generateOrganizationReportPdfBlob(data);
  const safeOrgName = formatSafeUnitName(data.organizationName);
  const defaultFilename = `Relatorio_${safeOrgName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  triggerPdfBlobDownload(blob, filename || defaultFilename);
};

export const generateExecutiveReportPdfBlob = async (data: ExecutiveReportData): Promise<Blob> => {
  const generationDate = format(new Date(), "dd 'de' MMMM 'de' yyyy, 'às' HH:mm", { locale: ptBR });
  
  const element = <ExecutiveReportPdf data={data} generationDate={generationDate} />;
  
  const asPdf = pdf(element);
  const blob = await asPdf.toBlob();
  
  return blob;
};

export const downloadExecutiveReportPdf = async (data: ExecutiveReportData, filename?: string) => {
  const blob = await generateExecutiveReportPdfBlob(data);
  const safeUnitName = formatSafeUnitName(data.unitName);
  const defaultFilename = `Relatorio_Executivo_${safeUnitName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  triggerPdfBlobDownload(blob, filename || defaultFilename);
};

export const generateStakeReportPdfBlob = async (data: StakeReportData): Promise<Blob> => {
  const generationDate = format(new Date(), "dd 'de' MMMM 'de' yyyy, 'às' HH:mm", { locale: ptBR });
  const element = <StakeReportPdf data={data} generationDate={generationDate} />;
  const asPdf = pdf(element);
  return asPdf.toBlob();
};

export const downloadStakeReportPdf = async (data: StakeReportData, filename?: string) => {
  const blob = await generateStakeReportPdfBlob(data);
  const safeStakeName = formatSafeUnitName(data.stakeName);
  const prefix = data.mode === 'compact' ? 'Resumo_Executivo_Estaca' : 'Indicadores_Estaca';
  const defaultFilename = `${prefix}_${safeStakeName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  triggerPdfBlobDownload(blob, filename || defaultFilename);
};

export function formatSafeUnitName(unitName?: string): string {
  if (!unitName) return 'Unidade';
  return unitName
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

export const generateSacramentalAtaPdfBlob = async (
  ata: SacramentalMeetingRecord,
  mode: 'standard' | 'simplified' = 'standard'
): Promise<Blob> => {
  const element = <SacramentalAtaPdf ata={ata} mode={mode} />;
  const asPdf = pdf(element);
  const blob = await asPdf.toBlob();
  return blob;
};

export const downloadSacramentalAtaPdf = async (
  ata: SacramentalMeetingRecord,
  mode: 'standard' | 'simplified' = 'standard'
) => {
  const blob = await generateSacramentalAtaPdfBlob(ata, mode);
  const url = URL.createObjectURL(blob);

  // Nomenclatura Padronizada: Ata_[NomeDaUnidade]_[AAAA-MM-DD]_[Tipo].pdf
  // Exemplo: Ata_Ala_Barreiro_2026-10-04_Padrao.pdf ou Ata_Ala_Barreiro_2026-10-04_Simplificado.pdf
  const rawUnitName = ata.groupName || ata.unitName || 'Unidade';
  const safeUnitName = formatSafeUnitName(rawUnitName);
  const datePart = (ata.date || format(new Date(), 'yyyy-MM-dd')).slice(0, 10);
  const typePart = mode === 'standard' ? 'Padrao' : 'Simplificado';
  const filename = `Ata_${safeUnitName}_${datePart}_${typePart}.pdf`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
};

export const generateSacramentalIndicatorsPdfBlob = async (
  data: SacramentalReportData
): Promise<Blob> => {
  const generationDate = format(new Date(), "dd 'de' MMMM 'de' yyyy, 'às' HH:mm", { locale: ptBR });
  const element = <SacramentalIndicatorsPdf data={data} generationDate={generationDate} />;
  const asPdf = pdf(element);
  const blob = await asPdf.toBlob();
  return blob;
};

export const downloadSacramentalIndicatorsPdf = async (data: SacramentalReportData) => {
  const blob = await generateSacramentalIndicatorsPdfBlob(data);
  const url = URL.createObjectURL(blob);

  const safeUnitName = formatSafeUnitName(data.unitName);
  const safePeriod = data.periodSlug.replace(/[^a-zA-Z0-9_-]/g, '_');
  const prefix =
    data.scope === 'participation'
      ? 'Participacao_Reunioes'
      : data.scope === 'hymns'
        ? 'Hinos_Reunioes'
        : 'Relatorio_Atas';
  const filename = `${prefix}_${safeUnitName}_${safePeriod}.pdf`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
};

