import React from 'react';
import { pdf, Font } from '@react-pdf/renderer';

// Evita tentativa do @react-pdf de carregar hyphenate/en-us em Node e preserva palavras em português
Font.registerHyphenationCallback(word => [word]);
import { UnitReportData, OrganizationReportData, ExecutiveReportData } from '../reports/types';
import { UnitReportPdf } from './templates/unit-report';
import { OrganizationReportPdf } from './templates/organization-report';
import { ExecutiveReportPdf } from './templates/executive-report';
import { SacramentalAtaPdf } from './templates/sacramental-minute-pdf';
import { SacramentalMeetingRecord } from '@/lib/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export const generateUnitReportPdfBlob = async (data: UnitReportData): Promise<Blob> => {
  const generationDate = format(new Date(), "dd 'de' MMMM 'de' yyyy, 'às' HH:mm", { locale: ptBR });
  
  const element = <UnitReportPdf data={data} generationDate={generationDate} />;
  
  const asPdf = pdf(element);
  const blob = await asPdf.toBlob();
  
  return blob;
};

export const downloadUnitReportPdf = async (data: UnitReportData, filename?: string) => {
  const blob = await generateUnitReportPdfBlob(data);
  const url = URL.createObjectURL(blob);
  
  const safeUnitName = data.unitName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const defaultFilename = `relatorio_unidade_${safeUnitName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || defaultFilename;
  
  document.body.appendChild(link);
  link.click();
  
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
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
  const url = URL.createObjectURL(blob);
  
  const safeOrgName = data.organizationName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const defaultFilename = `Relatorio_${safeOrgName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || defaultFilename;
  
  document.body.appendChild(link);
  link.click();
  
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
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
  const url = URL.createObjectURL(blob);
  
  const safeUnitName = data.unitName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const defaultFilename = `Relatorio_Executivo_${safeUnitName}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || defaultFilename;
  
  document.body.appendChild(link);
  link.click();
  
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

function formatSafeUnitName(unitName?: string): string {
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

