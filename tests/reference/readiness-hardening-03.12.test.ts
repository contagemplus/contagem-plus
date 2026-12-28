import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { computeStakeAnalytics } from '@/lib/analytics/stake-metrics';
import type { AttendanceRecord, AttendanceSession, Member, Unit } from '@/lib/types';
import { evaluatePre0401Gates } from '../../scripts/verify-pre-0401-gates.mjs';
import { verifyPublicRepoSafety } from '../../scripts/verify-public-repo-safety.mjs';

const ROOT = process.cwd();

describe('03.12 (Hardening) — Correção de pendências e riscos residuais', () => {
  it('1. /estaca/dados repassa allowedUnitIds em getStakeAnalytics e rotula unidades delegadas', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'app', '(app)', 'estaca', 'dados', 'client.tsx'),
      'utf8'
    );
    assert.match(src, /allowedUnitIds:\s*hasFullUnitAccess\s*\?\s*undefined\s*:\s*responsibleUnitIds/);
    assert.match(src, /Minhas unidades delegadas/);
    assert.equal(src.includes('Visão geral da Estaca'), false);

    const now = '2026-12-27T12:00:00.000Z';
    const units: Unit[] = [
      { id: 'u1', name: 'Ala Um', active: true, stakeId: 'st1' },
      { id: 'u2', name: 'Ala Dois', active: true, stakeId: 'st1' },
    ];
    const members: Member[] = [
      { id: 'm1', unitId: 'u1', fullName: 'Membro Um', gender: 'M', participatesInAttendance: true, createdAt: now, updatedAt: now },
      { id: 'm2', unitId: 'u2', fullName: 'Membro Dois', gender: 'F', participatesInAttendance: true, createdAt: now, updatedAt: now },
    ];
    const sessionsByUnit: Record<string, AttendanceSession[]> = {
      u1: [{ id: 's1', unitId: 'u1', sessionDate: '2026-12-20', visitorsCount: 0, status: 'completed', createdAt: now, updatedAt: now }],
      u2: [{ id: 's2', unitId: 'u2', sessionDate: '2026-12-20', visitorsCount: 0, status: 'completed', createdAt: now, updatedAt: now }],
    };
    const records: Record<string, AttendanceRecord[]> = {
      s1: [{ id: 'r1', sessionId: 's1', memberId: 'm1', present: true, memberNameSnapshot: 'Membro Um' }],
      s2: [{ id: 'r2', sessionId: 's2', memberId: 'm2', present: true, memberNameSnapshot: 'Membro Dois' }],
    };

    const restricted = computeStakeAnalytics(
      {
        stakeId: 'st1',
        units,
        members,
        groupsByUnit: { u1: [], u2: [] },
        sessionsByUnit,
        getRecordsForSession: (sid) => records[sid] || [],
        familiesByUnit: { u1: [], u2: [] },
        unitCallingsByUnit: { u1: [], u2: [] },
      },
      {
        year: 2026,
        periodType: 'quarter',
        quarter: 4,
        month: 11,
        selectedUnitId: 'all',
        allowedUnitIds: ['u1'],
      }
    );

    assert.equal(restricted.activeUnitsCount, 1);
    assert.deepEqual(
      restricted.unitBreakdown.map((u) => u.unitId),
      ['u1']
    );
  });

  it('2. Material Symbols Outlined é 100% self-hosted (wOF2), CSP bloqueia Google Fonts e SW faz precache', () => {
    const fontPath = path.join(ROOT, 'public', 'fonts', 'material-symbols-outlined.woff2');
    assert.equal(fs.existsSync(fontPath), true, 'Fonte self-hosted deve existir em public/fonts/');
    const buf = fs.readFileSync(fontPath);
    assert.ok(buf.byteLength > 400_000, `Tamanho inesperado do woff2: ${buf.byteLength}`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'wOF2', 'Magic bytes devem ser wOF2');

    const globals = fs.readFileSync(path.join(ROOT, 'app', 'globals.css'), 'utf8');
    assert.match(globals, /@font-face\s*\{[\s\S]*?'Material Symbols Outlined'[\s\S]*?\/fonts\/material-symbols-outlined\.woff2/);

    const layout = fs.readFileSync(path.join(ROOT, 'app', 'layout.tsx'), 'utf8');
    assert.equal(layout.includes('fonts.googleapis.com'), false);
    assert.equal(layout.includes('fonts.gstatic.com'), false);

    const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
    assert.equal(nextConfig.includes('fonts.googleapis.com'), false);
    assert.equal(nextConfig.includes('fonts.gstatic.com'), false);
    assert.match(nextConfig, /source:\s*'\/fonts\/:path\*'/);
    assert.match(nextConfig, /max-age=31536000,\s*immutable/);

    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    assert.match(sw, /'\/fonts\/material-symbols-outlined\.woff2'/);
    assert.match(sw, /pathname\.startsWith\('\/fonts\/'\)/);
  });

  it('3. verifyPublicRepoSafety aprova o repo atual e bloqueia vazamentos acidentais', () => {
    const current = verifyPublicRepoSafety(ROOT);
    assert.equal(current.ok, true, `Violações inesperadas: ${JSON.stringify(current.violations)}`);

    const synthetic = verifyPublicRepoSafety(ROOT, {
      files: [
        'docs/relatorio.xlsx',
        'docs/export.pdf',
        'backup.dump',
        'dump-fora.sql',
        '.env.local',
        'tmp/backup-local.json',
      ],
      readFileContent: (rel: string) =>
        rel === 'tmp/backup-local.json'
          ? '{"schemaVersion":2,"members":[],"sessions":[]}'
          : '',
    });
    assert.equal(synthetic.ok, false);
    const codes = new Set(synthetic.violations.map((v) => v.code));
    assert.equal(codes.has('FORBIDDEN_EXPORT_BINARY'), true);
    assert.equal(codes.has('FORBIDDEN_SECRET_OR_DATA_PATH'), true);
    assert.equal(codes.has('FORBIDDEN_OUTSIDE_SQL'), true);
    assert.equal(codes.has('FORBIDDEN_BACKUP_JSON'), true);
  });

  it('4. evaluatePre0401Gates aprova strictProd com kit LGPD preenchido e bloqueia se placeholders retornarem', async () => {
    const strictReal = await evaluatePre0401Gates({ rootDir: ROOT, strictProd: true });
    assert.equal(strictReal.automatedGatesOk, true);
    assert.equal(strictReal.checks.lgpdTemplates.exists, true);
    assert.equal(strictReal.checks.lgpdTemplates.count, 0);
    assert.equal(strictReal.readyForProdStrict, true);

    const strictBlocked = await evaluatePre0401Gates({
      rootDir: ROOT,
      strictProd: true,
      lgpdPlaceholderCount: 3,
    });
    assert.equal(strictBlocked.readyForProdStrict, false);

    const ciSrc = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
    assert.match(ciSrc, /node scripts\/verify-public-repo-safety\.mjs/);
  });

  it('5. kit LGPD respeita terminologia oficial (sem "pastoral"/"pastorais") e cita fontes self-hosted', () => {
    const lgpd = fs.readFileSync(
      path.join(ROOT, 'docs', 'governanca-lgpd-templates-03.09.md'),
      'utf8'
    );
    assert.equal(/\bpastora(?:l|is)\b/i.test(lgpd), false, 'Evitar termo pastoral/pastorais');
    assert.match(lgpd, /100% self-hosted/);
    assert.match(lgpd, /verify-pre-0401-gates\.mjs --strict-prod/);
  });
});
