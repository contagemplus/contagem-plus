import { db } from '../storage';
import { StakeSpeakingProgram, StakeSpeakingAssignment, StakeScheduleStatus } from '../types';

function id(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
}

function fourthSundays(year: number): string[] {
  const result: string[] = [];
  for (let month = 0; month < 12; month++) {
    const days = new Date(year, month + 1, 0).getDate();
    let count = 0;
    for (let day = 1; day <= days; day++) {
      const d = new Date(year, month, day);
      if (d.getDay() === 0) {
        count++;
        if (count === 4) {
          result.push(d.toISOString().slice(0,10));
          break;
        }
      }
    }
  }
  return result;
}

export function getFourthSundays(year: number) {
  return fourthSundays(year);
}

export function getStakeSpeakingScheduleOverview(stakeId: string) {
  const programs = db.getStakeSpeakingPrograms(stakeId);
  const upcomingPrograms = programs.filter(p => p.status === 'published' || p.status === 'draft')
    .sort((a,b)=>a.date.localeCompare(b.date));
  return {
    upcomingPrograms,
    completedPrograms: programs.filter(p=>p.status==='completed'),
    canceledPrograms: programs.filter(p=>p.status==='canceled'),
    nextProgram: upcomingPrograms[0],
    nextMonthPrograms: upcomingPrograms.slice(0,4),
    metrics: {
      upcoming: upcomingPrograms.length,
      completed: programs.filter(p=>p.status==='completed').length
    }
  };
}

export function createStakeSpeakingProgram(stakeId: string, input: Partial<StakeSpeakingProgram>) {
  const now = new Date().toISOString();
  const program: StakeSpeakingProgram = {
    id: id('schedule'),
    stakeId,
    date: input.date!,
    status: input.status || 'draft',
    topics: input.topics || [],
    generalNotes: input.generalNotes,
    createdAt: now,
    updatedAt: now
  };
  db.saveStakeSpeakingProgram(program);
  return program;
}

export function updateStakeSpeakingProgram(stakeId: string, programId: string, patch: Partial<StakeSpeakingProgram>) {
  const current = db.getStakeSpeakingProgram(programId);
  if (!current || current.stakeId !== stakeId) throw new Error('Programação não encontrada.');
  const updated = {...current, ...patch, updatedAt:new Date().toISOString()};
  db.saveStakeSpeakingProgram(updated);
  return updated;
}

export function publishStakeSpeakingProgram(stakeId:string, programId:string) {
  return updateStakeSpeakingProgram(stakeId, programId, {
    status:'published',
    publishedAt:new Date().toISOString()
  });
}

export function completeStakeSpeakingProgram(stakeId:string, programId:string) {
  return updateStakeSpeakingProgram(stakeId, programId, {status:'completed'});
}

export function cancelStakeSpeakingProgram(stakeId:string, programId:string) {
  return updateStakeSpeakingProgram(stakeId, programId, {status:'canceled'});
}


export function getStakeSpeakingScheduleDetails(stakeId: string, programId: string) {
  const program = db.getStakeSpeakingProgram(programId);
  if (!program || program.stakeId !== stakeId) throw new Error('Programação não encontrada.');
  return { program, assignments: db.getStakeSpeakingAssignments(programId) };
}

export function addStakeSpeakingTopic(stakeId: string, programId: string, topic: {id?:string; title:string; link?:string; notes?:string}) {
  const program = db.getStakeSpeakingProgram(programId);
  if (!program || program.stakeId !== stakeId) throw new Error('Programação não encontrada.');
  const newTopic = {
    id: topic.id || id('topic'),
    title: topic.title,
    link: topic.link,
    notes: topic.notes,
  };
  return updateStakeSpeakingProgram(stakeId, programId, {topics:[...(program.topics||[]), newTopic]});
}

export function createStakeSpeakingAssignment(input: Omit<StakeSpeakingAssignment,'id'|'createdAt'|'updatedAt'>) {
  const now=new Date().toISOString();
  const assignment={...input,id:id('assignment'),createdAt:now,updatedAt:now};
  db.saveStakeSpeakingAssignment(assignment);
  return assignment;
}


export function getStakeScheduleUnits(stakeId: string) {
  return db.getUnitsByStake(stakeId).filter(u => u.active !== false);
}

export function getUnitGroupsForSchedule(unitId: string) {
  return db.getActiveGroupsForUnit(unitId);
}

export function addStakeSpeakingAssignmentForStake(
  stakeId: string,
  input: Omit<StakeSpeakingAssignment,'id'|'createdAt'|'updatedAt'>
) {
  const unit = db.getUnit(input.responsibleUnitId);
  if (!unit || unit.stakeId !== stakeId) throw new Error('Unidade fora do escopo da Estaca.');
  if (input.groupId) {
    const group = db.getGroup(input.groupId);
    if (!group || group.responsibleUnitId !== input.responsibleUnitId || group.status !== 'active') {
      throw new Error('Grupo inválido para esta designação.');
    }
  }
  const existing = db.getStakeSpeakingAssignments(input.programId).find(a => a.responsibleUnitId === input.responsibleUnitId && (a.groupId || null) === (input.groupId || null) && a.status !== 'canceled');
  if (existing) throw new Error('Já existe uma designação para esta reunião.');
  return createStakeSpeakingAssignment(input);
}
