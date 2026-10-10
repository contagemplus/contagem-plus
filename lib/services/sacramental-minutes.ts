import { SacramentalMeetingRecord } from '../types';

const STORAGE_KEY = 'contagem_atas_sacramentais';

export const SacramentalMinutesService = {
  getAll: (unitId: string, groupId?: string | null): SacramentalMeetingRecord[] => {
    if (typeof window === 'undefined') return [];
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return [];
      const atas: SacramentalMeetingRecord[] = JSON.parse(data);
      return atas
        .filter(a => {
          if (a.unitId !== unitId) return false;
          if (groupId === undefined) return true;
          if (groupId === null) return !a.groupId;
          return a.groupId === groupId;
        })
        .sort((a, b) => b.date.localeCompare(a.date));
    } catch (e) {
      return [];
    }
  },

  getById: (unitId: string, id: string): SacramentalMeetingRecord | undefined => {
    return SacramentalMinutesService.getAll(unitId).find(a => a.id === id);
  },

  getByDate: (unitId: string, dateStr: string, groupId?: string | null): SacramentalMeetingRecord | undefined => {
    return SacramentalMinutesService.getAll(unitId, groupId).find(a => a.date === dateStr);
  },

  save: (record: SacramentalMeetingRecord) => {
    if (typeof window === 'undefined') return;
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      const atas: SacramentalMeetingRecord[] = data ? JSON.parse(data) : [];
      const index = atas.findIndex(a => a.id === record.id);
      if (index >= 0) {
        atas[index] = { ...record, updatedAt: new Date().toISOString() };
      } else {
        atas.push({ ...record, updatedAt: new Date().toISOString() });
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(atas));
    } catch (e) {
      console.error(e);
    }
  },

  delete: (id: string) => {
    if (typeof window === 'undefined') return;
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return;
      const atas: SacramentalMeetingRecord[] = JSON.parse(data);
      const filtered = atas.filter(a => a.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    } catch (e) {
      console.error(e);
    }
  },

  formatHymnDisplay: (number?: number, title?: string): string => {
    if (number && title) {
      // Check if title already starts with the number
      if (title.trim().startsWith(number.toString())) {
        return title;
      }
      return `Nº ${number} — ${title}`;
    }
    if (title) return title;
    return '—';
  },

  getUnitMeetingTitle: (ata: { unitName?: string; unitType?: 'ala' | 'ramo'; groupName?: string; groupId?: string }): string => {
    if (ata.groupName) {
      return `Ata da Reunião Sacramental - ${ata.groupName}`;
    }
    const isBranch = ata.unitType === 'ramo' || (ata.unitName ? ata.unitName.toLowerCase().startsWith('ramo') : false);
    const cleanName = ata.unitName ? ata.unitName.replace(/^(ala|ramo)\s+/i, '').trim() : '';
    if (isBranch) {
      return cleanName ? `Ata da Reunião Sacramental do Ramo ${cleanName}` : 'Ata da Reunião Sacramental do Ramo';
    }
    return cleanName ? `Ata da Reunião Sacramental da Ala ${cleanName}` : 'Ata da Reunião Sacramental da Ala';
  },

  resolveUnitInfo: (unitId: string, unitName?: string, unitType?: 'ala' | 'ramo'): { unitType: 'ala' | 'ramo'; fullUnitName: string; cleanName: string } => {
    let type: 'ala' | 'ramo' = unitType || 'ala';
    let baseName = unitName || '';
    
    const cleanName = baseName.replace(/^(ala|ramo)\s+/i, '').trim();
    const typeLabel = type === 'ramo' ? 'Ramo' : 'Ala';
    const fullUnitName = cleanName ? `${typeLabel} ${cleanName}` : (baseName || typeLabel);
    return { unitType: type, fullUnitName, cleanName };
  }
};

const TEMPLATES_STORAGE_KEY = 'contagem_welcome_templates';

export const WelcomeMemberTemplatesService = {
  get: (unitId: string): import('../types').WelcomeMemberTemplates => {
    const defaultTemplates: import('../types').WelcomeMemberTemplates = {
      unitId,
      maleTemplate: 'Gostaríamos de dar as boas-vindas ao irmão [Nome], que recentemente passou a fazer parte da nossa ala.',
      femaleTemplate: 'Gostaríamos de dar as boas-vindas à irmã [Nome], que recentemente passou a fazer parte da nossa ala.',
      pluralTemplate: 'Gostaríamos de dar as boas-vindas aos irmãos e irmãs [Nomes], que recentemente passaram a fazer parte da nossa ala.',
      familyTemplate: 'Gostaríamos de dar as boas-vindas à família [Nome], que recentemente passou a fazer parte da nossa ala.',
      supportTemplate: 'Estamos felizes em recebê-los. Aqueles que desejarem demonstrar apoio, manifestem-se.',

      convertMaleTemplate: 'Gostaríamos de dar as boas-vindas ao irmão [Nome], que foi recentemente batizado e confirmado membro da Igreja.',
      convertFemaleTemplate: 'Gostaríamos de dar as boas-vindas à irmã [Nome], que foi recentemente batizada e confirmada membro da Igreja.',
      convertPluralTemplate: 'Gostaríamos de dar as boas-vindas aos irmãos e irmãs [Nomes], que foram recentemente batizados e confirmados membros da Igreja.',
      convertFamilyTemplate: 'Gostaríamos de dar as boas-vindas à família [Nome], que foram recentemente batizados e confirmados membros da Igreja.',
      convertSupportTemplate: 'Estamos muito felizes em tê-los conosco. Aqueles que desejarem manifestar seu apoio e boas-vindas, favor manifestar-se.'
    };

    if (typeof window === 'undefined') return defaultTemplates;
    try {
      const data = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (!data) return defaultTemplates;
      const templates = JSON.parse(data);
      return { ...defaultTemplates, ...(templates[unitId] || {}) };
    } catch (e) {
      return defaultTemplates;
    }
  },

  save: (templates: import('../types').WelcomeMemberTemplates) => {
    if (typeof window === 'undefined') return;
    try {
      const data = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      const allTemplates = data ? JSON.parse(data) : {};
      allTemplates[templates.unitId] = templates;
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(allTemplates));
    } catch (e) {
      console.error(e);
    }
  }
};
