import { db } from '../storage';
import { Policies } from '../auth/permissions';
import {
  StakeConference,
  StakeConferenceSession,
  StakeConferenceStatus,
  StakeConferenceContent,
  StakeConferenceSessionSpeaker,
  StakeConferenceTransmissionUnit,
  ConferenceAssignment,
  ConferenceAttendance,
} from '../types';

export type CreateConferenceAssignmentInput = Omit<ConferenceAssignment, 'id' | 'createdAt' | 'updatedAt'>;
export type CreateConferenceAttendanceInput = Omit<ConferenceAttendance, 'id' | 'createdAt' | 'updatedAt'>;

function generateId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
}

export function getStakeConferenceOverview(stakeId: string) {
  const conferences = db.getStakeConferences(stakeId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const upcoming = conferences.filter(c => c.status === 'scheduled' || c.status === 'draft');
  return {
    nextConference: upcoming.sort((a,b)=>a.createdAt.localeCompare(b.createdAt))[0],
    upcomingConferences: upcoming,
    history: conferences.filter(c => c.status === 'completed'),
    canceled: conferences.filter(c => c.status === 'canceled'),
    metrics: { total: conferences.length }
  };
}

export function createStakeConference(stakeId: string, input: Partial<StakeConference>) {
  const now = new Date().toISOString();
  const conference: StakeConference = {
    id: generateId('conference'),
    stakeId,
    title: input.title || `Conferência da Estaca`,
    year: input.year || new Date().getFullYear(),
    status: input.status || 'draft',
    theme: input.theme,
    scripture: input.scripture,
    presidingAuthority: input.presidingAuthority,
    createdAt: now,
    updatedAt: now,
  };
  db.saveStakeConference(conference);
  return conference;
}

export function updateStakeConference(conference: StakeConference) {
  db.saveStakeConference({...conference, updatedAt: new Date().toISOString()});
  return conference;
}


export function createStakeConferenceSession(conferenceId: string, input: Partial<StakeConferenceSession>) {
  const now = new Date().toISOString();
  const session: StakeConferenceSession = {
    id: generateId('conference_session'),
    conferenceId,
    type: input.type || 'general_session',
    title: input.title || 'Sessão da Conferência',
    date: input.date || now.slice(0,10),
    startTime: input.startTime,
    location: input.location,
    description: input.description,
    createdAt: now,
    updatedAt: now,
  };
  db.saveStakeConferenceSession(session);
  return session;
}

export function updateStakeConferenceSession(session: StakeConferenceSession) {
  const updated = { ...session, updatedAt: new Date().toISOString() };
  db.saveStakeConferenceSession(updated);
  return updated;
}

export function getStakeConferenceDetail(conferenceId: string) {
  const conference = db.getStakeConferenceById(conferenceId);
  return {
    conference,
    sessions: db.getStakeConferenceSessions(conferenceId),
    assignments: db.getConferenceAssignments(conferenceId),
    attendances: db.getConferenceAttendances(conferenceId),
  };
}

export function createConferenceAssignment(input: CreateConferenceAssignmentInput): ConferenceAssignment {
  const now = new Date().toISOString();
  const assignment: ConferenceAssignment = {
    id: generateId('conference_assignment'),
    createdAt: now,
    updatedAt: now,
    ...input,
  };
  db.saveConferenceAssignment(assignment);
  return assignment;
}

export function createConferenceAttendance(input: CreateConferenceAttendanceInput): ConferenceAttendance {
  const now = new Date().toISOString();
  const attendance: ConferenceAttendance = {
    id: generateId('conference_attendance'),
    createdAt: now,
    updatedAt: now,
    ...input,
  };
  db.saveConferenceAttendance(attendance);
  return attendance;
}

export function getConferenceAttendanceSummary(conferenceId: string) {
  return db.getConferenceAttendances(conferenceId);
}

export function getConferenceAssignments(conferenceId: string) {
  return db.getConferenceAssignments(conferenceId);
}



export function createStakeConferenceTransmission(input: Omit<StakeConferenceTransmissionUnit, 'id'|'createdAt'|'updatedAt'>) {
  const now = new Date().toISOString();
  const item: StakeConferenceTransmissionUnit = {
    id: generateId('conference_transmission'),
    ...input,
    createdAt: now,
    updatedAt: now,
  };
  db.saveStakeConferenceTransmission(item);
  return item;
}

export function updateStakeConferenceTransmission(item: StakeConferenceTransmissionUnit) {
  const updated = { ...item, updatedAt: new Date().toISOString() };
  db.saveStakeConferenceTransmission(updated);
  return updated;
}

export function getStakeConferenceTransmissionOverview(conferenceId: string) {
  return db.getStakeConferenceTransmissions(conferenceId);
}


export function completeStakeConference(conference: StakeConference) {
  return updateStakeConference({ ...conference, status: 'completed' });
}

export function cancelStakeConference(conference: StakeConference) {
  return updateStakeConference({ ...conference, status: 'canceled' });
}

export function publishStakeConference(conference: StakeConference) {
  return updateStakeConference({ ...conference, status: 'scheduled' });
}


export function updateConferenceAssignment(assignment: ConferenceAssignment): ConferenceAssignment {
  const updated: ConferenceAssignment = { ...assignment, updatedAt: new Date().toISOString() };
  db.saveConferenceAssignment(updated);
  return updated;
}

export function updateConferenceAttendance(attendance: ConferenceAttendance): ConferenceAttendance {
  const updated: ConferenceAttendance = { ...attendance, updatedAt: new Date().toISOString() };
  db.saveConferenceAttendance(updated);
  return updated;
}


export function getConferenceAdministrativeSummary(conferenceId: string) {
  const detail = getStakeConferenceDetail(conferenceId);
  return {
    conference: detail.conference,
    sessionsCount: detail.sessions.length,
    assignmentsCount: detail.assignments.length,
    attendanceCount: detail.attendances.length,
    sessions: detail.sessions,
    assignments: detail.assignments,
    attendances: detail.attendances,
  };
}

/**
 * Retorna a visão administrativa das sessões de uma conferência.
 * Mantém a página desacoplada do storage e permite futura evolução para API.
 */
export function getStakeConferenceSessionOverview(conferenceId: string) {
  const sessions = db.getStakeConferenceSessions(conferenceId).sort((a, b) =>
    `${a.date} ${a.startTime || ''}`.localeCompare(`${b.date} ${b.startTime || ''}`)
  );

  return {
    sessions,
    total: sessions.length,
    upcoming: sessions.filter((session) => session.date >= new Date().toISOString().slice(0, 10)),
    completed: sessions.filter((session) => session.date < new Date().toISOString().slice(0, 10)),
  };
}

/**
 * Atualização administrativa de sessão de conferência.
 * Não remove histórico.
 */
export function updateStakeConferenceSessionData(
  session: StakeConferenceSession,
  changes: Partial<StakeConferenceSession>
) {
  const updated: StakeConferenceSession = {
    ...session,
    ...changes,
    id: session.id,
    conferenceId: session.conferenceId,
    updatedAt: new Date().toISOString(),
  };

  db.saveStakeConferenceSession(updated);
  return updated;
}


/**
 * Conteúdo administrativo da ata da conferência.
 * Mantém informações opcionais: campos vazios não precisam aparecer na visualização.
 */
export function getStakeConferenceContent(conferenceId: string) {
  return db.getStakeConferenceContent(conferenceId);
}

export function updateStakeConferenceContent(conferenceId: string, input: Partial<StakeConferenceContent>) {
  const current = db.getStakeConferenceContent(conferenceId);
  const now = new Date().toISOString();

  const content: StakeConferenceContent = {
    id: current?.id || generateId('conference_content'),
    conferenceId,
    openingPrayer: input.openingPrayer ?? current?.openingPrayer,
    closingPrayer: input.closingPrayer ?? current?.closingPrayer,
    devotionalSpeaker: input.devotionalSpeaker ?? current?.devotionalSpeaker,
    devotionalSummary: input.devotionalSummary ?? current?.devotionalSummary,
    generalNotes: input.generalNotes ?? current?.generalNotes,
    createdAt: current?.createdAt || now,
    updatedAt: now,
  };

  db.saveStakeConferenceContent(content);
  return content;
}

export function getStakeConferencePublishedView(conferenceId: string) {
  const detail = getStakeConferenceDetail(conferenceId);
  return {
    conference: detail.conference,
    sessions: detail.sessions,
    content: db.getStakeConferenceContent(conferenceId),
    assignments: detail.assignments,
    attendances: detail.attendances,
  };
}



export function addStakeConferenceSessionSpeaker(sessionId: string, input: Partial<StakeConferenceSessionSpeaker>) {
  const now = new Date().toISOString();
  const speaker: StakeConferenceSessionSpeaker = {
    id: generateId('conference_speaker'),
    sessionId,
    name: input.name || 'Orador',
    role: input.role,
    memberId: input.memberId,
    order: input.order ?? 0,
    createdAt: now,
    updatedAt: now,
  };

  db.saveStakeConferenceSessionSpeaker(speaker);
  return speaker;
}

export function getStakeConferenceSessionSpeakers(sessionId: string) {
  return db.getStakeConferenceSessionSpeakers(sessionId)
    .sort((a,b) => a.order - b.order);
}

export function updateStakeConferenceSessionSpeaker(speaker: StakeConferenceSessionSpeaker) {
  const updated = { ...speaker, updatedAt: new Date().toISOString() };
  db.saveStakeConferenceSessionSpeaker(updated);
  return updated;
}


export function removeStakeConferenceSessionSpeaker(speakerId: string) {
  const speaker = db.getStakeConferenceSessionSpeakers().find((item: StakeConferenceSessionSpeaker) => item.id === speakerId);
  if (!speaker) return null;
  // Preserva histórico: apenas marca remoção administrativa quando suportado.
  const updated: StakeConferenceSessionSpeaker = { ...speaker, updatedAt: new Date().toISOString(), removed: true };
  db.saveStakeConferenceSessionSpeaker(updated);
  return updated;
}

export function reorderStakeConferenceSessionSpeakers(sessionId: string, speakerIds: string[]) {
  const speakers = db.getStakeConferenceSessionSpeakers(sessionId);
  speakerIds.forEach((id, index) => {
    const speaker = speakers.find((item: StakeConferenceSessionSpeaker) => item.id === id);
    if (speaker) {
      db.saveStakeConferenceSessionSpeaker({
        ...speaker,
        order: index + 1,
        updatedAt: new Date().toISOString(),
      });
    }
  });
  return getStakeConferenceSessionSpeakers(sessionId);
}

export function getStakeConferenceProgramPreview(conferenceId: string) {
  const detail = getStakeConferenceDetail(conferenceId);
  return {
    conference: detail.conference,
    sessions: detail.sessions.map((session: StakeConferenceSession) => ({
      ...session,
      speakers: getStakeConferenceSessionSpeakers(session.id),
    })),
    content: db.getStakeConferenceContent(conferenceId),
  };
}


export function getPublishedStakeConferencePreview(stakeId: string) {
  const overview = getStakeConferenceOverview(stakeId);
  const published = (overview.upcomingConferences || [])
    .filter((conference: StakeConference) => conference.status === 'scheduled')
    .sort((a: StakeConference, b: StakeConference) => {
      const ay = `${a.year || ''}-${a.createdAt || ''}`;
      const by = `${b.year || ''}-${b.createdAt || ''}`;
      return ay.localeCompare(by);
    });

  if (!published.length) {
    return null;
  }

  return getStakeConferenceProgramPreview(published[0].id);
}

export function canViewStakeConferenceDraft(role: string | undefined) {
  // Backwards compatible signature: converts role to a mock user object
  return Policies.canManageConferences({ role } as any);
}

export function canEditStakeConference(role: string | undefined) {
  return Policies.canManageConferences({ role } as any);
}



/**
 * Resumo administrativo da frequência numérica das sessões da Conferência.
 * Não utiliza AttendanceSession e não interfere na frequência nominal das unidades.
 */
export function getStakeConferenceAttendanceOverview(conferenceId: string) {
  const conference = db.getStakeConferenceById(conferenceId);
  const sessions = db.getStakeConferenceSessions(conferenceId);
  const attendances = db.getConferenceAttendances(conferenceId);

  const bySession = sessions.map(session => ({
    session,
    attendances: attendances.filter(item => item.sessionId === session.id),
    total: attendances
      .filter(item => item.sessionId === session.id)
      .reduce((sum, item) => sum + item.quantity, 0),
  }));

  const total = attendances.reduce((sum, item) => sum + item.quantity, 0);

  return {
    conference,
    sessions: bySession,
    attendances,
    total,
    totalAttendance: total,
    unitsCount: new Set(attendances.map(item => item.unitId)).size,
  };
}

/**
 * Lança ou atualiza a quantidade numérica de participantes de uma unidade
 * em uma sessão de conferência.
 */
export function saveStakeConferenceAttendance(input: {
  conferenceId: string;
  sessionId?: string;
  unitId: string;
  quantity: number;
}) {
  const existing = db.getConferenceAttendances(input.conferenceId)
    .find(item => item.unitId === input.unitId && item.sessionId === input.sessionId);

  const now = new Date().toISOString();

  const attendance = existing
    ? { ...existing, quantity: input.quantity, updatedAt: now }
    : {
        id: generateId('conference_attendance'),
        conferenceId: input.conferenceId,
        sessionId: input.sessionId,
        unitId: input.unitId,
        quantity: input.quantity,
        createdAt: now,
        updatedAt: now,
      };

  db.saveConferenceAttendance(attendance);
  return attendance;
}


export function getStakeConferenceAdministrativeSummary(conferenceId: string) {
  const detail = getStakeConferenceDetail(conferenceId);
  const transmissions = getStakeConferenceTransmissionOverview(conferenceId);
  const program = getStakeConferenceProgramPreview(conferenceId);
  const attendance = getStakeConferenceAttendanceOverview(conferenceId);

  return {
    conference: detail.conference,
    sessionsCount: detail.sessions.length,
    assignmentsCount: detail.assignments.length,
    transmissionCount: transmissions?.length || 0,
    attendanceTotal: attendance?.total || 0,
    sessions: detail.sessions,
    publishedProgram: program,
  };
}


export function getConferenceAttendanceOverview(conferenceId: string) {
  const attendances = db.getConferenceAttendances(conferenceId);
  return {
    total: attendances.reduce((sum, item) => sum + (item.quantity || 0), 0),
    byUnit: attendances,
  };
}
