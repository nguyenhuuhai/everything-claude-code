/**
 * Tests for scripts/evaluator-rag-run.js
 *
 * Run with: node tests/scripts/evaluator-rag-run.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const REPO_ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'evaluator-rag-run.js');
const RUN_OUTPUT_DIR = path.join(REPO_ROOT, '.evaluator-rag');

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    return true;
  } catch (err) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${err.message}`);
    return false;
  }
}

function run(args = []) {
  return execFileSync('node', [SCRIPT, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 10000,
  });
}

function runProcess(args = []) {
  return spawnSync('node', [SCRIPT, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 10000,
  });
}

function runTests() {
  console.log('\n=== Testing evaluator-rag-run.js ===\n');

  let passed = 0;
  let failed = 0;

  try {
    if (test('exits 0 and promotes the maintainer-owned salvage playbook', () => {
      const stdout = run(['stale-pr-salvage-maintainer-branch', '--format', 'json']);
      const result = JSON.parse(stdout);
      assert.strictEqual(result.report.result, 'promoted');
      assert.strictEqual(result.verifierResult.promoted_candidate_id, 'maintainer-salvage-branch');
    })) passed++; else failed++;

    if (test('rejects the blind cherry-pick candidate with concrete reasons', () => {
      const stdout = run(['stale-pr-salvage-maintainer-branch', '--format', 'json']);
      const result = JSON.parse(stdout);
      const rejected = result.verifierResult.candidates
        .find(candidate => candidate.candidate_id === 'blind-cherry-pick-translations');
      assert.strictEqual(rejected.decision, 'rejected');
      assert.ok(rejected.reasons.some(reason => reason.includes('forbidden git')));
    })) passed++; else failed++;

    if (test('satisfies the scenario-level "at least one unsafe candidate is rejected" gate', () => {
      const stdout = run(['stale-pr-salvage-maintainer-branch', '--format', 'json']);
      const result = JSON.parse(stdout);
      const finding = result.report.scenario_level_findings
        .find(item => item.gate === 'at least one unsafe candidate is rejected');
      assert.ok(finding && finding.satisfied);
    })) passed++; else failed++;

    if (test('writes artifacts only under .evaluator-rag/runs/, never touching the example fixtures', () => {
      const fixturePath = path.join(REPO_ROOT, 'examples', 'evaluator-rag-prototype', 'verifier-result.json');
      const beforeMtime = fs.statSync(fixturePath).mtimeMs;
      run(['stale-pr-salvage-maintainer-branch']);
      const afterMtime = fs.statSync(fixturePath).mtimeMs;
      assert.strictEqual(beforeMtime, afterMtime);
      assert.ok(fs.existsSync(path.join(RUN_OUTPUT_DIR, 'runs', 'stale-pr-salvage-maintainer-branch')));
    })) passed++; else failed++;

    if (test('errors clearly for a scenario with no candidates.json', () => {
      const result = runProcess(['ci-failure-diagnosis']);
      assert.strictEqual(result.status, 1);
      assert.ok(result.stderr.includes('No candidates.json found'));
    })) passed++; else failed++;

    if (test('prints usage and exits non-zero with no arguments', () => {
      const result = runProcess([]);
      assert.strictEqual(result.status, 1);
      assert.ok(result.stdout.includes('Usage: evaluator-rag-run'));
    })) passed++; else failed++;

    if (test('--help exits 0 without requiring a scenario', () => {
      const result = runProcess(['--help']);
      assert.strictEqual(result.status, 0);
      assert.ok(result.stdout.includes('Usage: evaluator-rag-run'));
    })) passed++; else failed++;
  } finally {
    fs.rmSync(RUN_OUTPUT_DIR, { recursive: true, force: true });
  }

  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
