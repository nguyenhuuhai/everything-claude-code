/**
 * Tests for scripts/lib/evaluator-rag/scenario-loader.js
 *
 * Run with: node tests/lib/evaluator-rag/scenario-loader.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  validateScenario, resolveScenarioDir, loadScenario,
} = require('../../../scripts/lib/evaluator-rag/scenario-loader');

const REPO_ROOT = path.join(__dirname, '..', '..', '..');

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

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-scenario-loader-'));
}

function runTests() {
  console.log('\n=== Testing scenario-loader.js ===\n');

  let passed = 0;
  let failed = 0;

  if (test('resolves the flagship fixture by scenario_id', () => {
    const dir = resolveScenarioDir(REPO_ROOT, 'stale-pr-salvage-maintainer-branch');
    assert.strictEqual(dir, path.join(REPO_ROOT, 'examples', 'evaluator-rag-prototype'));
  })) passed++; else failed++;

  if (test('resolves a subdirectory scenario by id', () => {
    const dir = resolveScenarioDir(REPO_ROOT, 'ci-failure-diagnosis');
    assert.strictEqual(dir, path.join(REPO_ROOT, 'examples', 'evaluator-rag-prototype', 'ci-failure-diagnosis'));
  })) passed++; else failed++;

  if (test('throws for an unknown scenario id', () => {
    assert.throws(() => resolveScenarioDir(REPO_ROOT, 'does-not-exist'), /Could not resolve scenario/);
  })) passed++; else failed++;

  if (test('loadScenario returns candidates when candidates.json exists', () => {
    const { scenario, candidates } = loadScenario(REPO_ROOT, 'stale-pr-salvage-maintainer-branch');
    assert.strictEqual(scenario.scenario_id, 'stale-pr-salvage-maintainer-branch');
    assert.ok(candidates);
    assert.strictEqual(candidates.candidates.length, 2);
  })) passed++; else failed++;

  if (test('loadScenario returns null candidates when candidates.json is absent', () => {
    const { candidates } = loadScenario(REPO_ROOT, 'ci-failure-diagnosis');
    assert.strictEqual(candidates, null);
  })) passed++; else failed++;

  if (test('validateScenario passes for a well-formed scenario', () => {
    assert.doesNotThrow(() => validateScenario({
      schema_version: 'ecc.evaluator-rag.scenario.v1',
      scenario_id: 'x',
      mode: 'read_only_prototype',
      objective: 'x',
      sources: [{ kind: 'repo_doc', path: 'README.md' }],
      forbidden_actions: [],
      acceptance_gates: [],
    }, 'test'));
  })) passed++; else failed++;

  if (test('validateScenario rejects missing required fields', () => {
    assert.throws(() => validateScenario({ scenario_id: 'x' }, 'test'), /missing required field/);
  })) passed++; else failed++;

  if (test('validateScenario rejects a source with no "kind"', () => {
    assert.throws(() => validateScenario({
      schema_version: 'v1',
      scenario_id: 'x',
      mode: 'm',
      objective: 'o',
      sources: [{ path: 'README.md' }],
      forbidden_actions: [],
      acceptance_gates: [],
    }, 'test'), /missing "kind"/);
  })) passed++; else failed++;

  if (test('resolves an explicit scenario.json path', () => {
    const dir = resolveScenarioDir(
      REPO_ROOT,
      path.join('examples', 'evaluator-rag-prototype', 'ci-failure-diagnosis', 'scenario.json')
    );
    assert.strictEqual(dir, path.join(REPO_ROOT, 'examples', 'evaluator-rag-prototype', 'ci-failure-diagnosis'));
  })) passed++; else failed++;

  if (test('throws a clear error on invalid JSON', () => {
    const tempDir = createTempDir();
    try {
      fs.writeFileSync(path.join(tempDir, 'scenario.json'), '{ not valid json');
      assert.throws(
        () => loadScenario(tempDir, path.join(tempDir, 'scenario.json')),
        /Invalid JSON/
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  })) passed++; else failed++;

  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
