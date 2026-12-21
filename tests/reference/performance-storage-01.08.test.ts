import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { db } from '@/lib/storage';
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import type { AttendanceRecord, AttendanceSession, Member, SacramentalMeetingRecord } from '@/lib/types';
import { createIsolatedBrowserEnv, SYNTHETIC_ATAS_KEY, SYNTHETIC_DB_KEY } from './helpers/isolated-storage';

function buildPastSundays(count: number): string[] {
  const result: string[] = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const todayIso = d.toISOString().slice(0, 10);
  while (d.getDay() !== 0) {
    d.setDate(d.getDate() - 1);
  }
  if (d.toISOString().slice(0, 10) === todayIso) {
    d.setDate(d.getDate() - 7);
  }
  for (let i = 0; i < count; i++) {
    const cur = new Date(d);
    cur.setDate(d.getDate() - i * 7);
    result.push(cur.toISOString().slice(0, 10));
  }
  return result;
}

describe('01.08 — Índices O(1) em LocalStorageDB e cache de atas sacramentais', () => {
  it('mantém índices atualizados em save/delete de sessões, membros, unidades, grupos e transações', () => {
    const env = createIsolatedBrowserEnv();
    try {
      const seed = env.seedSyntheticBase();
      const nowIso = new Date().toISOString();

      // Aquece os índices
      assert.equal(db.getUnit(seed.unit.id)?.id, seed.unit.id);
      assert.equal(db.getGroup(seed.group.id)?.id, seed.group.id);
      assert.equal(db.getMember(seed.members[0].id)?.id, seed.members[0].id);

      // Salva novo membro e confirma índice
      const extraMember: Member = {
        id: 'mem_perf_test_new',
        unitId: seed.unit.id,
        fullName: 'Membro Índice Teste',
        gender: 'M',
        birthYear: 1990,
        birthMonth: 5,
        participatesInAttendance: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.saveMember(extraMember);
      assert.equal(db.getMember(extraMember.id)?.fullName, 'Membro Índice Teste');
      assert.equal(db.getMembers(seed.unit.id).some((m) => m.id === extraMember.id), true);

      // Imutabilidade da lista retornada pelos índices
      const sessionsBefore = db.getAllSessionsForUnit(seed.unit.id);
      const countBefore = sessionsBefore.length;
      sessionsBefore.push({
        id: 'fake_mutated',
        unitId: seed.unit.id,
        sessionDate: seed.sundays[0],
        visitorsCount: 0,
        status: 'completed',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      assert.equal(db.getAllSessionsForUnit(seed.unit.id).length, countBefore, 'mutação externa não deve afetar o índice');

      // saveSession + getRecordsForSession + getRecordsForMember
      const session: AttendanceSession = {
        id: 'sess_idx_01',
        unitId: seed.unit.id,
        sessionDate: seed.sundays[0],
        visitorsCount: 1,
        status: 'completed',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const records: AttendanceRecord[] = [
        {
          id: `r_${session.id}_${extraMember.id}`,
          sessionId: session.id,
          memberId: extraMember.id,
          present: true,
          memberNameSnapshot: extraMember.fullName,
        },
      ];
      db.saveSession(session, records);
      assert.equal(db.getSession(session.id)?.id, session.id);
      assert.equal(db.getRecordsForSession(session.id).length, 1);
      assert.equal(db.getRecordsForMember(extraMember.id).length, 1);

      // Mutação externa do array retornado por getRecordsForSession não deve corromper cache
      const rCopy = db.getRecordsForSession(session.id);
      rCopy.pop();
      assert.equal(db.getRecordsForSession(session.id).length, 1);

      // Transação com rollback não deve sujar índices
      db.beginTransaction();
      db.deleteSession(session.id);
      assert.equal(db.getSession(session.id), undefined, 'dentro da transação deve refletir exclusão');
      db.rollbackTransaction();
      assert.equal(db.getSession(session.id)?.id, session.id, 'após rollback sessão deve permanecer indexada');

      // Transação com commit deve atualizar índices
      db.beginTransaction();
      db.deleteSession(session.id);
      db.commitTransaction();
      assert.equal(db.getSession(session.id), undefined);
      assert.equal(db.getRecordsForSession(session.id).length, 0);
      assert.equal(db.getRecordsForMember(extraMember.id).length, 0);

      // saveUnit e saveGroup
      db.saveUnit({ id: 'unit_idx_new', name: 'Ala Nova Índice', active: true, stakeId: seed.stake.id });
      assert.equal(db.getUnit('unit_idx_new')?.name, 'Ala Nova Índice');
      db.saveGroup({
        id: 'grp_idx_new',
        name: 'Grupo Novo Índice',
        responsibleUnitId: 'unit_idx_new',
        status: 'active',
        dayOfWeek: 'Domingo',
        time: '09:00',
        location: 'Capela Sintética',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      assert.equal(db.getGroup('grp_idx_new')?.name, 'Grupo Novo Índice');
    } finally {
      env.restore();
    }
  });

  it('invalida corretamente o cache de parse de SacramentalMinutesService em save, delete e alteração externa', () => {
    const env = createIsolatedBrowserEnv();
    try {
      const seed = env.seedSyntheticBase();
      const nowIso = new Date().toISOString();

      const baseAta: SacramentalMeetingRecord = {
        id: 'ata_cache_1',
        unitId: seed.unit.id,
        date: seed.sundays[0],
        isFastAndTestimony: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      assert.equal(SacramentalMinutesService.getAll(seed.unit.id).length, 0);
      SacramentalMinutesService.save(baseAta);
      assert.equal(SacramentalMinutesService.getAll(seed.unit.id).length, 1);

      // Alteração externa direta no localStorage
      const externalAta: SacramentalMeetingRecord = {
        ...baseAta,
        id: 'ata_cache_2',
        date: seed.sundays[1],
      };
      localStorage.setItem(SYNTHETIC_ATAS_KEY, JSON.stringify([baseAta, externalAta]));
      assert.equal(SacramentalMinutesService.getAll(seed.unit.id).length, 2);

      // Exclusão
      SacramentalMinutesService.delete('ata_cache_1');
      assert.equal(SacramentalMinutesService.getAll(seed.unit.id).length, 1);

      // Limpeza externa
      localStorage.removeItem(SYNTHETIC_ATAS_KEY);
      assert.equal(SacramentalMinutesService.getAll(seed.unit.id).length, 0);
    } finally {
      env.restore();
    }
  });

  it('consulta 52 sessões com 600 membros (~31.200 registros) via índice em < 100ms', () => {
    const env = createIsolatedBrowserEnv();
    try {
      const seed = env.seedSyntheticBase();
      const nowIso = new Date().toISOString();
      const sundays = buildPastSundays(52);

      const members: Member[] = [];
      for (let i = 0; i < 600; i++) {
        members.push({
          id: `mem_bench_${i}`,
          unitId: seed.unit.id,
          fullName: `Pessoa Bench ${i}`,
          gender: i % 2 === 0 ? 'F' : 'M',
          birthYear: 1985,
          birthMonth: 1,
          participatesInAttendance: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      const sessions: AttendanceSession[] = [];
      const records: AttendanceRecord[] = [];
      sundays.forEach((sundayIso, sIdx) => {
        const sId = `sess_bench_${sIdx}`;
        sessions.push({
          id: sId,
          unitId: seed.unit.id,
          sessionDate: sundayIso,
          visitorsCount: 0,
          status: 'completed',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        for (let mIdx = 0; mIdx < members.length; mIdx++) {
          records.push({
            id: `r_${sId}_${members[mIdx].id}`,
            sessionId: sId,
            memberId: members[mIdx].id,
            present: (mIdx + sIdx) % 2 === 0,
            memberNameSnapshot: members[mIdx].fullName,
          });
        }
      });

      const payload = {
        _version: 1,
        stakes: [seed.stake],
        units: [seed.unit],
        groups: [seed.group],
        members,
        families: [],
        users: [seed.unitUser],
        sessions,
        records,
      };
      localStorage.setItem(SYNTHETIC_DB_KEY, JSON.stringify(payload));
      db.invalidateCache();

      // Primeira leitura constrói índice; leituras subsequentes são O(1)
      const firstRead = db.getRecordsForSession('sess_bench_0');
      assert.equal(firstRead.length, 600);

      const t0 = performance.now();
      let total = 0;
      for (let sIdx = 0; sIdx < 52; sIdx++) {
        total += db.getRecordsForSession(`sess_bench_${sIdx}`).length;
      }
      const elapsedMs = performance.now() - t0;

      assert.equal(total, 52 * 600);
      assert.equal(
        elapsedMs < 100,
        true,
        `52x getRecordsForSession sobre 31.200 registros levou ${elapsedMs.toFixed(1)}ms (esperado < 100ms)`
      );
    } finally {
      env.restore();
    }
  });
});
