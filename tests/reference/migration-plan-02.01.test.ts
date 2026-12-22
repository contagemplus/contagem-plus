import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();
const MIG_DIR = path.join(ROOT, '_reversa_sdd', 'migration');

describe('02.01 — Plano de migração com Reversa', () => {
  it('1. todos os artefatos obrigatórios em _reversa_sdd/migration/ e docs/ existem e não estão vazios', () => {
    const required = [
      'migration_brief.md',
      'paradigm_decision.md',
      'topology_decision.md',
      'screen_modernization_decision.md',
      'target_data_model.md',
      'target_architecture.md',
      'data_migration_plan.md',
      'parity_specs.md',
      'ambiguity_log.md',
      'handoff.md',
      '.state.json',
    ];

    for (const file of required) {
      const full = path.join(MIG_DIR, file);
      assert.equal(fs.existsSync(full), true, `Artefato ausente: _reversa_sdd/migration/${file}`);
      assert.ok(fs.readFileSync(full, 'utf8').trim().length > 100, `Artefato vazio/curto: ${file}`);
    }

    const summary = path.join(ROOT, 'docs', 'plano-migracao-reversa-02.01.md');
    assert.equal(fs.existsSync(summary), true, 'Resumo executivo em docs/ deve existir');
  });

  it('2. .state.json é válido e registra DEC-01..DEC-06 como aprovadas pelo usuário', () => {
    const state = JSON.parse(fs.readFileSync(path.join(MIG_DIR, '.state.json'), 'utf8'));
    assert.equal(state.currentAgent?.status, 'complete');
    assert.equal(state.currentAgent?.topologyApproved, true);
    assert.equal(state.currentAgent?.screenModeApproved, true);
    assert.deepEqual(state.pendingDecisions, []);
    for (const id of ['DEC-01', 'DEC-02', 'DEC-03', 'DEC-04', 'DEC-05', 'DEC-06']) {
      assert.ok(state.resolvedDecisions?.[id], `Decisão resolvida ausente em .state.json: ${id}`);
    }
  });

  it('3. modelo de dados e arquitetura cobrem RLS, legacy_id, OCC, offline/outbox, rollback e zero cargos novos', () => {
    const model = fs.readFileSync(path.join(MIG_DIR, 'target_data_model.md'), 'utf8');
    assert.match(model, /legacy_id/);
    assert.match(model, /gen_random_uuid\(\)/);
    assert.match(model, /version integer not null default 1/);
    assert.match(model, /attendance_sessions/);
    assert.match(model, /attendance_records/);
    assert.match(model, /sacramental_minutes/);
    assert.match(model, /conference_confirmation_forms/);
    assert.match(model, /rate_limit_buckets/);

    const arch = fs.readFileSync(path.join(MIG_DIR, 'target_architecture.md'), 'utf8');
    assert.match(arch, /FORCE ROW LEVEL SECURITY/);
    assert.match(arch, /\(select auth\.uid\(\)\)/);
    assert.match(arch, /SET search_path = ''/);
    assert.match(arch, /outbox/);
    assert.match(arch, /409 Conflict/);
    assert.match(arch, /Nenhum cargo novo é criado/);

    const plan = fs.readFileSync(path.join(MIG_DIR, 'data_migration_plan.md'), 'utf8');
    assert.match(plan, /Rollback/i);
    assert.match(plan, /reconciliação/i);
    assert.match(plan, /passwordHash/);
  });

  it('4. ambiguity_log registra DEC-01..DEC-06 resolvidas (com regra segura de DEC-02) e SDKs Supabase com versoes fixadas (02.04)', () => {
    const log = fs.readFileSync(path.join(MIG_DIR, 'ambiguity_log.md'), 'utf8');
    for (const id of ['DEC-01', 'DEC-02', 'DEC-03', 'DEC-04', 'DEC-05', 'DEC-06']) {
      assert.ok(log.includes(id), `ambiguity_log.md deve listar ${id}`);
    }
    assert.match(log, /E-mail real obrigatório/i);
    assert.match(log, /nenhum líder ou tabela `public\.\*` tem acesso às senhas/i);

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const deps = pkg.dependencies || {};
    assert.match(String(deps['@supabase/supabase-js'] || ''), /^\d+\.\d+\.\d+$/, '@supabase/supabase-js deve estar fixado (02.04)');
    assert.match(String(deps['@supabase/ssr'] || ''), /^\d+\.\d+\.\d+$/, '@supabase/ssr deve estar fixado (02.04)');
  });
});
