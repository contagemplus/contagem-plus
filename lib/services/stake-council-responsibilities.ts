export interface CouncilMemberResponsibilityRecord {
  id: string;
  name: string;
  originUnit?: string;
  supportedBy?: string;
  supportDate?: string;
  phone?: string;
  assignedUnits: string[];
  responsibilities: string[];
  organizations: string[];
  relatedIndicators: string[];
}

export interface ResponsibilityAuditEntry {
  id: string;
  user: string;
  date: string;
  field: string;
  before?: string;
  after?: string;
}

export interface CouncilReferenceCatalogItem {
  id: string;
  name: string;
  description?: string;
  active: boolean;
}

export function getCouncilMemberResponsibilities(): CouncilMemberResponsibilityRecord[] {
  return [];
}

export function getCouncilStewardshipCatalogs() {
  return {
    stewardships: [
      { id: "missionary_work", name: "Obra Missionária", active: true },
      { id: "seminary", name: "Seminário", active: true },
      { id: "family_history", name: "Templo e História da Família", active: true },
    ],
    organizations: [
      { id: "primary", name: "Primária", active: true },
      { id: "young_women", name: "Moças", active: true },
      { id: "young_men", name: "Rapazes", active: true },
      { id: "relief_society", name: "Sociedade de Socorro", active: true },
      { id: "elders_quorum", name: "Quórum de Élderes", active: true },
    ],
    areaVisionIndicators: [
      { id: "va1", name: "Frequência na Reunião Sacramental", active: true },
      { id: "va2", name: "Membros Participantes", active: true },
      { id: "va3", name: "Membros Retornando", active: true },
      { id: "va4", name: "Novos Membros", active: true },
      { id: "va5", name: "Batismos de Conversos", active: true },
      { id: "va6", name: "Missionários Servindo", active: true },
      { id: "va7", name: "Recomendações para o Templo", active: true },
    ],
    quarterlyReportIndicators: [
      { id: "rt7", name: "Frequência", active: true },
    ],
  };
}

export function canEditCouncilResponsibilities(role?: string) {
  return [
    "stake_president",
    "stake_counselor",
    "stake_secretary",
  ].includes(role ?? "");
}

export function updateCouncilMemberResponsibility(
  memberId: string,
  data: Partial<CouncilMemberResponsibilityRecord>
) {
  return {
    memberId,
    updatedFields: Object.keys(data),
  };
}


export interface CouncilResponsibilityLink {
  stewardshipId: string;
  organizationId?: string;
  indicatorIds: string[];
}

export function getCouncilResponsibilityLinks(): CouncilResponsibilityLink[] {
  return [
    {
      stewardshipId: "missionary_work",
      organizationId: "elders_quorum",
      indicatorIds: ["va6"],
    },
    {
      stewardshipId: "seminary",
      indicatorIds: ["va6"],
    },
    {
      stewardshipId: "family_history",
      indicatorIds: ["va7"],
    },
  ];
}
