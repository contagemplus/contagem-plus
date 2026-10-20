import {
  AttendanceRecord, AttendanceSession, Member, Unit, UnitGroup, User, UnitProfile,
  StakeOrganization, StakeCalling, StakeAssignment, StakeCouncilMeeting,
  UnitFamily, UnitConference,
} from './types';
import { CONTAGEM_STAKE_ID, createContagemStake } from './services/stakes';
import { subDays, format, subYears, parseISO } from 'date-fns';

export function seedDemoData() {
  const seedTimestamp = new Date().toISOString();
  const stakes = [createContagemStake(seedTimestamp)];
  const units: Unit[] = [
    { id: 'u1', name: 'Ala Barreiro', active: true, stakeId: CONTAGEM_STAKE_ID },
    { id: 'u2', name: 'Ala Eldorado', active: true, stakeId: CONTAGEM_STAKE_ID },
    { id: 'u3', name: 'Ala Industrial', active: true, stakeId: CONTAGEM_STAKE_ID },
    { id: 'u4', name: 'Ala Riacho', active: true, stakeId: CONTAGEM_STAKE_ID },
    { id: 'u5', name: 'Ramo Amazonas', active: true, stakeId: CONTAGEM_STAKE_ID },
    { id: 'u6', name: 'Ala Central', active: true, stakeId: CONTAGEM_STAKE_ID },
  ];

  const groups: UnitGroup[] = [
    {
      id: 'g_olhos_dagua',
      name: "Grupo Olhos d'Água",
      responsibleUnitId: 'u1',
      dayOfWeek: 'Domingo',
      time: '18:00',
      location: '',
      status: 'active',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    },
  ];

  const unitProfiles: UnitProfile[] = [
    {
      unitId: 'u1',
      unitType: 'ala',
      parentUnitName: 'Estaca Contagem',
      location: {
        addressLine1: 'R. José Brandão, 44 - Barreiro',
        addressLine2: 'Belo Horizonte - MG',
        zipCode: '30640-020',
        mapUrl: 'https://maps.app.goo.gl/NNLvQ8UBZqFvg7Vo7',
      },
      sacramentMeeting: {
        dayOfWeek: 'Domingo',
        time: '10:00',
        onlineUrl: 'https://zoom.us/j/91715002951?pwd=VPpWQZWPjfdjVdGSWeCUsWZpBZm2qs.1'
      },
      otherMeetings: [],
      socialLinks: {
        instagram: 'https://www.instagram.com/alabarreirosud',
        calendar: 'https://www.churchofjesuschrist.org/calendar/month?lang=por&date=1747247170372'
      },
      leadership: [
        {
          id: 'grp_bispado',
          groupName: 'Bispado',
          positions: [
            { id: 'pos1', title: 'Bispo', name: 'Samuel Vilchez Gonçalves', phone: '31 985253175', isOpen: false },
            { id: 'pos2', title: 'Primeiro Conselheiro', name: 'Glayson Silva Soares', phone: '31 983477118', isOpen: false },
            { id: 'pos3', title: 'Segundo Conselheiro', name: 'Vicente Lopes Xavier', phone: '31 985963879', isOpen: false }
          ]
        },
        {
          id: 'grp_secretarias',
          groupName: 'Secretarias',
          positions: [
            { id: 'pos4', title: 'Secretário da Ala', name: 'Epaminondas Vilchez Gonçalves', phone: '34 984365978', isOpen: false },
            { id: 'pos5', title: 'Secretário Adjunto da Ala', name: 'Diêgo Felipe Cota Antão', phone: '31 990002744', isOpen: false },
            { id: 'pos6', title: 'Secretário Executivo', name: 'Marcelo Silva Duarte', phone: '31 999064246', isOpen: false },
            { id: 'pos7', title: 'Secretário Executivo Assistente', name: 'Christopher Jonathan Teixeira Barreto', phone: '31 982406088', isOpen: false }
          ]
        },
        {
          id: 'grp_elderes',
          groupName: 'Quórum de Élderes',
          positions: [
            { id: 'pos8', title: 'Presidente', name: 'Amilton Araújo Junior Carvalho', phone: '31 994999218', isOpen: false },
            { id: 'pos9', title: 'Primeiro Conselheiro', name: 'José Vicente Jacinto', phone: '31 971085180', isOpen: false },
            { id: 'pos10', title: 'Segundo Conselheiro', name: 'Chamado em Aberto', isOpen: true },
            { id: 'pos11', title: 'Secretário', name: 'Chamado em Aberto', isOpen: true }
          ]
        },
        {
          id: 'grp_conselho',
          groupName: 'Conselho da Ala',
          positions: [
            { id: 'pos12', title: 'Líder da Missão da Ala', name: 'Wallace Seixas dos Santos', phone: '31 987272206', isOpen: false },
            { id: 'pos13', title: 'Presidente da Sociedade de Socorro', name: 'Maria Helena Rodrigues', phone: '31 991234567', isOpen: false },
            { id: 'pos14', title: 'Presidente das Moças', name: 'Camila Santos Silveira', phone: '31 987654321', isOpen: false },
            { id: 'pos15', title: 'Presidente da Primária', name: 'Luciana Ferreira Pinto', phone: '31 976543210', isOpen: false },
            { id: 'pos16', title: 'Presidente da Escola Dominical', name: 'Roberto Carlos Moreira', phone: '31 998765432', isOpen: false }
          ]
        }
      ],
      updatedAt: new Date().toISOString()
    }
  ];

  const users: User[] = [
    { id: 'usr1', username: 'barreiro', role: 'unidade', unitId: 'u1' },
    { id: 'usr_estaca', username: 'estaca', role: 'estaca', stakeId: CONTAGEM_STAKE_ID },
  ];

  const members: Member[] = [];
  const sessions: AttendanceSession[] = [];
  const records: AttendanceRecord[] = [];

  const now = new Date();
  const lastSunday = new Date();
  lastSunday.setDate(now.getDate() - now.getDay());

  // Generate for Ala Barreiro (u1)
  const familyNames = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes'];
  const firstNamesM = ['João', 'Pedro', 'Lucas', 'Mateus', 'Marcos', 'Gabriel', 'Rafael', 'Daniel', 'Carlos', 'José'];
  const firstNamesF = ['Maria', 'Ana', 'Julia', 'Beatriz', 'Mariana', 'Larissa', 'Camila', 'Letícia', 'Amanda', 'Fernanda'];

  let memberIdCounter = 1;
  let recordIdCounter = 1;

  for (const unit of units) {
    const numMembers = unit.id === 'u1' ? 180 : Math.floor(Math.random() * 100) + 50;
    
    for (let i = 0; i < numMembers; i++) {
      const isMale = Math.random() > 0.5;
      const firstName = isMale ? firstNamesM[Math.floor(Math.random() * firstNamesM.length)] : firstNamesF[Math.floor(Math.random() * firstNamesF.length)];
      const family = familyNames[Math.floor(Math.random() * familyNames.length)];
      
      // Age distribution
      const isConvert = unit.id === 'u1' && i < 6;
      let age = 0;
      if (isConvert) {
        age = Math.floor(Math.random() * 25) + 18; // 18-42 (recent adult converts)
      } else {
        const ageGroup = Math.random();
        if (ageGroup < 0.08) age = Math.floor(Math.random() * 3); // 0-2 (Berçário)
        else if (ageGroup < 0.28) age = Math.floor(Math.random() * 9) + 3; // 3-11 (Primária)
        else if (ageGroup < 0.5) age = Math.floor(Math.random() * 6) + 12; // 12-17 (Jovens)
        else if (ageGroup < 0.7) age = Math.floor(Math.random() * 18) + 18; // 18-35 (JAS)
        else age = Math.floor(Math.random() * 45) + 36; // 36-80
      }

      const randomMonth = Math.floor(Math.random() * 12);
      const randomDay = Math.floor(Math.random() * 28) + 1;
      const birthDate = format(new Date(now.getFullYear() - age, randomMonth, randomDay), 'yyyy-MM-dd');
      
      let baptismDate: string | undefined = undefined;
      if (isConvert) {
        // Recent converts baptized in the last 12 months
        baptismDate = format(subDays(lastSunday, (i + 1) * 35), 'yyyy-MM-dd');
      }

      members.push({
        id: `m${memberIdCounter++}`,
        unitId: unit.id,
        fullName: `${firstName} ${family}`,
        gender: isMale ? 'M' : 'F',
        birthDate,
        baptismDate,
        participatesInAttendance: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    // Generate 8 weeks of sessions
    for (let w = 0; w < 8; w++) {
      const sessionDate = format(subDays(lastSunday, w * 7), 'yyyy-MM-dd');
      const sessionId = `s_${unit.id}_${w}`;
      
      sessions.push({
        id: sessionId,
        unitId: unit.id,
        sessionDate,
        visitorsCount: Math.floor(Math.random() * 15),
        noSacrament: w === 3,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const unitMembers = members.filter(m => m.unitId === unit.id && true);
      
      // Base attendance rate for the unit (~40-60%)
      const unitBaseRate = 0.4 + (Math.random() * 0.2);

      for (const m of unitMembers) {
        // Some members are very frequent, some occasional, some inactive
        const memberHash = (parseInt(m.id.replace('m', '')) % 10) / 10;
        let isPresent = false;
        
        if (memberHash > 0.8) {
           // Inactive/Rarely attends
           isPresent = Math.random() < 0.1;
        } else if (memberHash < 0.3) {
           // Very frequent
           isPresent = Math.random() < 0.9;
        } else {
           // Average
           isPresent = Math.random() < unitBaseRate;
        }

        records.push({
          id: `r${recordIdCounter++}`,
          sessionId,
          memberId: m.id,
          present: isPresent,
          memberNameSnapshot: m.fullName,
        });
      }
    }
  }

  const stakeOrganizations: StakeOrganization[] = [
    { id: 'so_presidencia', stakeId: CONTAGEM_STAKE_ID, name: 'Presidência da Estaca', type: 'presidencia_estaca', status: 'active', displayOrder: 1, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_sumo_conselho', stakeId: CONTAGEM_STAKE_ID, name: 'Sumo Conselho', type: 'sumo_conselho', status: 'active', displayOrder: 2, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_sociedade_socorro', stakeId: CONTAGEM_STAKE_ID, name: 'Sociedade de Socorro da Estaca', type: 'sociedade_socorro', status: 'active', displayOrder: 3, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_quorum_elderes', stakeId: CONTAGEM_STAKE_ID, name: 'Quórum de Élderes da Estaca', type: 'quorum_elderes', status: 'active', displayOrder: 4, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_rapazes', stakeId: CONTAGEM_STAKE_ID, name: 'Rapazes da Estaca', type: 'rapazes', status: 'active', displayOrder: 5, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_mocas', stakeId: CONTAGEM_STAKE_ID, name: 'Moças da Estaca', type: 'mocas', status: 'active', displayOrder: 6, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_primaria', stakeId: CONTAGEM_STAKE_ID, name: 'Primária da Estaca', type: 'primaria', status: 'active', displayOrder: 7, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_escola_dominical', stakeId: CONTAGEM_STAKE_ID, name: 'Escola Dominical da Estaca', type: 'escola_dominical', status: 'active', displayOrder: 8, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_jovens_adultos', stakeId: CONTAGEM_STAKE_ID, name: 'Jovens Adultos da Estaca', type: 'jovens_adultos', status: 'active', displayOrder: 9, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_obra_missionaria', stakeId: CONTAGEM_STAKE_ID, name: 'Obra Missionária da Estaca', type: 'obra_missionaria', status: 'active', displayOrder: 10, createdAt: seedTimestamp, updatedAt: seedTimestamp },
    { id: 'so_templo_historia', stakeId: CONTAGEM_STAKE_ID, name: 'Templo e História da Família da Estaca', type: 'templo_historia_familia', status: 'active', displayOrder: 11, createdAt: seedTimestamp, updatedAt: seedTimestamp },
  ];

  const stakeCallings: StakeCalling[] = [];
  const stakeAssignments: StakeAssignment[] = [];
  const stakeCouncilMeetings: StakeCouncilMeeting[] = [];

  const families: UnitFamily[] = [];
  const u1Members = members.filter(m => m.unitId === 'u1');
  if (u1Members.length >= 8) {
    families.push({
      id: 'fam_silva_1',
      unitId: 'u1',
      name: 'Silva',
      leaderMemberId: u1Members[0].id,
      members: [
        { memberId: u1Members[0].id, role: 'pai' },
        { memberId: u1Members[1].id, role: 'mae' },
        { memberId: u1Members[2].id, role: 'filho' },
      ],
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
    families.push({
      id: 'fam_lopes_1',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: u1Members[3].id,
      members: [
        { memberId: u1Members[3].id, role: 'pai' },
        { memberId: u1Members[4].id, role: 'mae' },
        { memberId: u1Members[5].id, role: 'filho' },
      ],
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
    families.push({
      id: 'fam_lopes_2',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: u1Members[6].id,
      members: [
        { memberId: u1Members[6].id, role: 'pai' },
        { memberId: u1Members[7].id, role: 'mae' },
      ],
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
  }

  const unitConferences: UnitConference[] = [
    {
      id: 'uc_barreiro_2026',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: 'u1', // Ala Barreiro
      date: '2026-03-15',
      time: '10:00',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    },
    {
      id: 'uc_eldorado_2026',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: 'u2', // Ala Eldorado
      date: '2026-03-22',
      time: '09:00',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    },
    {
      id: 'uc_industrial_2026',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: 'u3', // Ala Industrial
      date: '2026-04-12',
      time: '10:00',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    },
    {
      id: 'uc_amazonas_2026',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: 'u5', // Ramo Amazonas
      date: '2026-05-17',
      time: '09:30',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    },
  ];

  return {
    stakes,
    units,
    groups,
    users,
    members,
    sessions,
    records,
    unitProfiles,
    stakeOrganizations,
    stakeCallings,
    stakeAssignments,
    stakeCouncilMeetings,
    families,
    unitConferences,
  };
}
