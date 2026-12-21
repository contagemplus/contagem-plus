import * as ExcelJS from 'exceljs';
import { format } from 'date-fns';
import type {
  ConferenceConfirmationForm,
  ConferenceConfirmationResponse,
} from '@/lib/types';
import { DEFAULT_CONFERENCE_ORGANIZATIONS } from '@/lib/services/conference-confirmation-forms';
import {
  CONFERENCE_CALLING_CATEGORIES,
  type ResolvedConferenceCalling,
} from '@/lib/services/conference-confirmation-callings';
import { sanitizeExcelString } from './preparers';
import {
  EXCEL_COLORS,
  parseIsoToExcelDate,
  applyExcelHeaderStyle,
  applyExcelDataRowStyle,
  applyExcelTotalRowStyle,
  triggerExcelDownload,
} from './styles';

const STAKE_PRIMARY = 'FF004F92';
const STAKE_PRIMARY_DARK = 'FF003B6F';

export interface ConferenceConfirmationsExcelInput {
  stakeName: string;
  conferenceTitle: string;
  scopeLabel?: string;
  forms: ConferenceConfirmationForm[];
  responses: ConferenceConfirmationResponse[];
  sessionTitlesMap?: Map<string, string>;
  responseCallingsMap?: Map<string, ResolvedConferenceCalling[]>;
}

function parseIsoDateTimeToExcel(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function extractBirthDateIsoFromResponse(
  response: ConferenceConfirmationResponse,
  form?: ConferenceConfirmationForm
): string | null {
  if (response.birthDateIso) return response.birthDateIso;
  const birthField = form?.fields.find(
    (f) => f.systemRole === 'birth_date' || f.type === 'birth_date'
  );
  if (!birthField) return null;
  const raw = response.answers[birthField.id];
  const str = Array.isArray(raw) ? raw[0] : raw;
  if (!str) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(str).trim());
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export async function buildConferenceConfirmationsExcelWorkbook(
  input: ConferenceConfirmationsExcelInput
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Contagem+';
  workbook.lastModifiedBy = 'Contagem+';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties = { fullCalcOnLoad: true };

  const formMap = new Map(input.forms.map((f) => [f.id, f]));
  const sessionMap = new Map<string, string>(input.sessionTitlesMap || []);
  for (const form of input.forms) {
    for (const snap of form.sessionsSnapshot || []) {
      if (!sessionMap.has(snap.id)) {
        sessionMap.set(snap.id, snap.title);
      }
    }
  }

  // Coleta perguntas personalizadas (não-estruturais) presentes nos formulários
  const customColumns: Array<{ key: string; label: string; fieldIds: string[] }> = [];
  const customByLabel = new Map<string, { key: string; label: string; fieldIds: string[] }>();

  for (const form of input.forms) {
    for (const field of form.fields || []) {
      if (field.systemRole) continue;
      const cleanLabel = field.label.trim();
      if (!cleanLabel) continue;
      const norm = cleanLabel.toLowerCase();
      let entry = customByLabel.get(norm);
      if (!entry) {
        entry = {
          key: `custom_${customColumns.length}`,
          label: cleanLabel,
          fieldIds: [field.id],
        };
        customByLabel.set(norm, entry);
        customColumns.push(entry);
      } else if (!entry.fieldIds.includes(field.id)) {
        entry.fieldIds.push(field.id);
      }
    }
  }

  // =========================================================================
  // ABA 1 — RESUMO
  // =========================================================================
  const wsResumo = workbook.addWorksheet('Resumo', {
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsResumo.getColumn('A').width = 40;
  wsResumo.getColumn('B').width = 22;
  wsResumo.getColumn('C').width = 18;

  wsResumo.mergeCells('A1:C1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = 'Contagem+ | Confirmação de Presença — Conferência da Estaca';
  titleCell.font = { name: 'Segoe UI', size: 14, bold: true, color: { argb: STAKE_PRIMARY } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  wsResumo.getRow(1).height = 26;

  wsResumo.mergeCells('A2:C2');
  const subCell = wsResumo.getCell('A2');
  subCell.value = `Exportado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}`;
  subCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: EXCEL_COLORS.textMuted } };

  let curRow = 4;
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'IDENTIFICAÇÃO';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  [
    { label: 'Estaca:', value: sanitizeExcelString(input.stakeName) },
    { label: 'Conferência:', value: sanitizeExcelString(input.conferenceTitle) },
    { label: 'Recorte:', value: sanitizeExcelString(input.scopeLabel || 'Todas as confirmações') },
    { label: 'Total de confirmados:', value: input.responses.length },
  ].forEach((item) => {
    wsResumo.getCell(`A${curRow}`).value = item.label;
    wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: EXCEL_COLORS.textDark } };
    wsResumo.getCell(`B${curRow}`).value = item.value;
    wsResumo.getCell(`B${curRow}`).font = { name: 'Segoe UI', size: 10, color: { argb: EXCEL_COLORS.textDark } };
    curRow++;
  });

  curRow++;

  // Tabela A: Previsão por Organização
  wsResumo.mergeCells(`A${curRow}:C${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'PREVISÃO POR ORGANIZAÇÃO';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const orgHeaderRow = wsResumo.getRow(curRow);
  orgHeaderRow.values = ['Organização', 'Confirmados', '% do Total'];
  applyExcelHeaderStyle(orgHeaderRow, STAKE_PRIMARY);
  curRow++;

  const orgCounts = new Map<string, number>();
  for (const org of DEFAULT_CONFERENCE_ORGANIZATIONS) {
    orgCounts.set(org, 0);
  }
  for (const resp of input.responses) {
    const key = resp.organization?.trim() || 'Não informada';
    orgCounts.set(key, (orgCounts.get(key) || 0) + 1);
  }

  const orgRowsList = Array.from(orgCounts.entries()).filter(
    ([org, count]) => count > 0 || (DEFAULT_CONFERENCE_ORGANIZATIONS as readonly string[]).includes(org)
  );
  const orgStartRow = curRow;
  const totalResponsesCount = input.responses.length;

  orgRowsList.forEach(([orgName, count], idx) => {
    const r = wsResumo.getRow(curRow);
    r.values = [
      sanitizeExcelString(orgName),
      count,
      totalResponsesCount > 0 ? count / totalResponsesCount : 0,
    ];
    applyExcelDataRowStyle(r, idx % 2 === 1);
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(2).numFmt = '#,##0';
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(3).numFmt = '0.0%';
    curRow++;
  });

  const orgEndRow = curRow - 1;
  if (orgEndRow >= orgStartRow) {
    const orgTotalRow = wsResumo.getRow(curRow);
    orgTotalRow.values = [
      'TOTAL',
      { formula: `SUM(B${orgStartRow}:B${orgEndRow})` },
      totalResponsesCount > 0 ? 1 : 0,
    ];
    applyExcelTotalRowStyle(orgTotalRow);
    orgTotalRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    orgTotalRow.getCell(2).numFmt = '#,##0';
    orgTotalRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    orgTotalRow.getCell(3).numFmt = '0.0%';
    curRow += 2;
  }

  // Tabela B: Previsão por Categoria de Chamado
  wsResumo.mergeCells(`A${curRow}:C${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'PREVISÃO POR CATEGORIA DE CHAMADO';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const callingHeaderRow = wsResumo.getRow(curRow);
  callingHeaderRow.values = ['Categoria do Chamado', 'Confirmados', '% do Total'];
  applyExcelHeaderStyle(callingHeaderRow, STAKE_PRIMARY);
  curRow++;

  const callingCatCounts = new Map<string, number>();
  for (const cat of CONFERENCE_CALLING_CATEGORIES) {
    callingCatCounts.set(cat, 0);
  }
  callingCatCounts.set('Outros chamados', 0);
  callingCatCounts.set('Sem chamado', 0);

  let withCallingPeopleCount = 0;
  for (const resp of input.responses) {
    const callings = input.responseCallingsMap?.get(resp.id) || [];
    if (callings.length === 0) {
      callingCatCounts.set('Sem chamado', (callingCatCounts.get('Sem chamado') || 0) + 1);
    } else {
      withCallingPeopleCount++;
      const uniqueCats = new Set(callings.map((c) => c.category));
      for (const cat of uniqueCats) {
        callingCatCounts.set(cat, (callingCatCounts.get(cat) || 0) + 1);
      }
    }
  }

  const callingCatEntries = Array.from(callingCatCounts.entries());
  callingCatEntries.forEach(([catName, count], idx) => {
    const r = wsResumo.getRow(curRow);
    r.values = [
      sanitizeExcelString(catName),
      count,
      totalResponsesCount > 0 ? count / totalResponsesCount : 0,
    ];
    applyExcelDataRowStyle(r, idx % 2 === 1);
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(2).numFmt = '#,##0';
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(3).numFmt = '0.0%';
    curRow++;
  });

  const callingSummaryRow = wsResumo.getRow(curRow);
  callingSummaryRow.values = [
    'PARTICIPANTES COM CHAMADO ATIVO',
    withCallingPeopleCount,
    totalResponsesCount > 0 ? withCallingPeopleCount / totalResponsesCount : 0,
  ];
  applyExcelTotalRowStyle(callingSummaryRow);
  callingSummaryRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
  callingSummaryRow.getCell(2).numFmt = '#,##0';
  callingSummaryRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
  callingSummaryRow.getCell(3).numFmt = '0.0%';
  curRow += 2;

  // Tabela C: Previsão por Sessão
  wsResumo.mergeCells(`A${curRow}:B${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'PREVISÃO POR SESSÃO';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const sessHeaderRow = wsResumo.getRow(curRow);
  sessHeaderRow.values = ['Sessão', 'Confirmados'];
  applyExcelHeaderStyle(sessHeaderRow, STAKE_PRIMARY);
  sessHeaderRow.getCell(3).fill = { type: 'pattern', pattern: 'none' };
  sessHeaderRow.getCell(3).border = {};
  curRow++;

  const sessionCounts = new Map<string, number>();
  for (const resp of input.responses) {
    for (const sId of resp.selectedSessionIds || []) {
      sessionCounts.set(sId, (sessionCounts.get(sId) || 0) + 1);
    }
  }
  const sessStartRow = curRow;
  const sessEntries = Array.from(sessionCounts.entries());
  if (sessEntries.length === 0) {
    const r = wsResumo.getRow(curRow);
    r.values = ['Nenhuma sessão com confirmações', 0];
    applyExcelDataRowStyle(r, false);
    r.getCell(3).border = {};
    r.getCell(3).fill = { type: 'pattern', pattern: 'none' };
    curRow += 2;
  } else {
    sessEntries.forEach(([sId, count], idx) => {
      const title = sessionMap.get(sId) || 'Sessão da Conferência';
      const r = wsResumo.getRow(curRow);
      r.values = [sanitizeExcelString(title), count];
      applyExcelDataRowStyle(r, idx % 2 === 1);
      r.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
      r.getCell(2).numFmt = '#,##0';
      r.getCell(3).border = {};
      r.getCell(3).fill = { type: 'pattern', pattern: 'none' };
      curRow++;
    });
    const sessEndRow = curRow - 1;
    const sessTotalRow = wsResumo.getRow(curRow);
    sessTotalRow.values = ['SOMA DE PRESENÇAS POR SESSÃO', { formula: `SUM(B${sessStartRow}:B${sessEndRow})` }];
    applyExcelTotalRowStyle(sessTotalRow);
    sessTotalRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    sessTotalRow.getCell(2).numFmt = '#,##0';
    sessTotalRow.getCell(3).border = {};
    sessTotalRow.getCell(3).fill = { type: 'pattern', pattern: 'none' };
    curRow += 2;
  }

  // Tabela D: Previsão por Unidade
  wsResumo.mergeCells(`A${curRow}:C${curRow}`);
  wsResumo.getCell(`A${curRow}`).value = 'PREVISÃO POR UNIDADE';
  wsResumo.getCell(`A${curRow}`).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: STAKE_PRIMARY_DARK } };
  curRow++;

  const unitHeaderRow = wsResumo.getRow(curRow);
  unitHeaderRow.values = ['Unidade', 'Confirmados', '% do Total'];
  applyExcelHeaderStyle(unitHeaderRow, STAKE_PRIMARY);
  curRow++;

  const unitCounts = new Map<string, number>();
  for (const resp of input.responses) {
    const unitLabel = resp.unitName?.trim() || 'Não informada';
    unitCounts.set(unitLabel, (unitCounts.get(unitLabel) || 0) + 1);
  }
  const unitEntries = Array.from(unitCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  const unitStartRow = curRow;

  unitEntries.forEach(([uName, count], idx) => {
    const r = wsResumo.getRow(curRow);
    r.values = [
      sanitizeExcelString(uName),
      count,
      totalResponsesCount > 0 ? count / totalResponsesCount : 0,
    ];
    applyExcelDataRowStyle(r, idx % 2 === 1);
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(2).numFmt = '#,##0';
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(3).numFmt = '0.0%';
    curRow++;
  });

  if (unitEntries.length > 0) {
    const unitEndRow = curRow - 1;
    const unitTotalRow = wsResumo.getRow(curRow);
    unitTotalRow.values = [
      'TOTAL',
      { formula: `SUM(B${unitStartRow}:B${unitEndRow})` },
      totalResponsesCount > 0 ? 1 : 0,
    ];
    applyExcelTotalRowStyle(unitTotalRow);
    unitTotalRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    unitTotalRow.getCell(2).numFmt = '#,##0';
    unitTotalRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    unitTotalRow.getCell(3).numFmt = '0.0%';
  }

  // =========================================================================
  // ABA 2 — CONFIRMADOS
  // =========================================================================
  const wsList = workbook.addWorksheet('Confirmados', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const baseColumns: Array<Partial<ExcelJS.Column>> = [
    { header: 'Data/Hora Confirmação', key: 'submittedAt', width: 22 },
    { header: 'Nome Completo', key: 'memberName', width: 34 },
    { header: 'Unidade', key: 'unitName', width: 24 },
    { header: 'Data de Nascimento', key: 'birthDate', width: 18 },
    { header: 'Organização', key: 'organization', width: 28 },
    { header: 'Chamado Atual', key: 'callingTitle', width: 34 },
    { header: 'Categoria do Chamado', key: 'callingCategory', width: 28 },
    { header: 'Sessões Confirmadas', key: 'sessions', width: 38 },
    { header: 'Formulário', key: 'formTitle', width: 30 },
    ...customColumns.map((col) => ({
      header: sanitizeExcelString(col.label),
      key: col.key,
      width: 26,
    })),
  ];

  wsList.columns = baseColumns;
  applyExcelHeaderStyle(wsList.getRow(1), STAKE_PRIMARY);

  const sortedResponses = [...input.responses].sort((a, b) =>
    b.submittedAt.localeCompare(a.submittedAt)
  );

  sortedResponses.forEach((resp, idx) => {
    const form = formMap.get(resp.formId);
    const sessionsLabel = (resp.selectedSessionIds || [])
      .map((sId) => sessionMap.get(sId) || sId)
      .join(', ');
    const birthDateIso = extractBirthDateIsoFromResponse(resp, form);
    const submittedDate = parseIsoDateTimeToExcel(resp.submittedAt);
    const birthDateObj = parseIsoToExcelDate(birthDateIso);

    const callings = input.responseCallingsMap?.get(resp.id) || [];
    const callingTitleLabel =
      callings.length > 0
        ? callings.map((c) => c.displayLabel).join(' | ')
        : 'Sem chamado';
    const callingCategoryLabel =
      callings.length > 0
        ? Array.from(new Set(callings.map((c) => c.category))).join(' | ')
        : 'Sem chamado';

    const rowPayload: Record<string, unknown> = {
      submittedAt: submittedDate || sanitizeExcelString(resp.submittedAt),
      memberName: sanitizeExcelString(resp.memberName),
      unitName: sanitizeExcelString(resp.unitName || 'Não informada'),
      birthDate: birthDateObj || '',
      organization: sanitizeExcelString(resp.organization || 'Não informada'),
      callingTitle: sanitizeExcelString(callingTitleLabel),
      callingCategory: sanitizeExcelString(callingCategoryLabel),
      sessions: sanitizeExcelString(sessionsLabel || '—'),
      formTitle: sanitizeExcelString(form?.title || 'Formulário da Conferência'),
    };

    for (const cCol of customColumns) {
      let answerStr = '';
      for (const fId of cCol.fieldIds) {
        const val = resp.answers?.[fId];
        if (val !== undefined) {
          answerStr = Array.isArray(val) ? val.join(', ') : String(val);
          break;
        }
      }
      rowPayload[cCol.key] = sanitizeExcelString(answerStr);
    }

    const row = wsList.addRow(rowPayload);
    applyExcelDataRowStyle(row, idx % 2 === 1, true);

    if (submittedDate) {
      row.getCell(1).numFmt = 'dd/mm/yyyy hh:mm';
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    }
    if (birthDateObj) {
      row.getCell(4).numFmt = 'dd/mm/yyyy';
      row.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };
    }
  });

  const lastDataRow = sortedResponses.length + 1;
  if (lastDataRow >= 2) {
    wsList.addRow([]);
    const totalRow = wsList.addRow({
      submittedAt: 'TOTAL CONFIRMADO',
      memberName: { formula: `SUBTOTAL(103, B2:B${lastDataRow})` },
    });
    applyExcelTotalRowStyle(totalRow);
    totalRow.getCell(2).numFmt = '#,##0 "pessoas"';
    totalRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };
  }

  wsList.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, lastDataRow), column: baseColumns.length },
  };

  return workbook;
}

export async function downloadConferenceConfirmationsExcel(
  input: ConferenceConfirmationsExcelInput,
  customFileName?: string
): Promise<void> {
  const workbook = await buildConferenceConfirmationsExcelWorkbook(input);
  const slug = input.conferenceTitle
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const dateSuffix = format(new Date(), 'yyyy-MM-dd');
  const fileName =
    customFileName || `confirmacoes-${slug || 'conferencia'}-${dateSuffix}.xlsx`;
  await triggerExcelDownload(workbook, fileName);
}
