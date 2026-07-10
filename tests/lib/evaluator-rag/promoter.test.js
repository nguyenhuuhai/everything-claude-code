/**
 * Tests for scripts/lib/evaluator-rag/promoter.js
 *
 * Run with: node tests/lib/evaluator-rag/promoter.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { assertInsideRunRoot, writeArtifacts } = require('../../../scripts/lib/evaluator-rag/promoter');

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
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-promoter-'));
}

function runTests() {
  console.log('\n=== Testing promoter.js ===\n');

  let passed = 0;
  let failed = 0;

  if (test('assertInsideRunRoot allows a path under the run root', () => {
    const runRoot = createTempDir();
    try {
      assert.doesNotThrow(() => assertInsideRunRoot(runRoot, path.join(runRoot, 'report.json')));
    } finally {
      fs.rmSync(runRoot, { recursive: true, force: true });
    }
  })) passed++; else failed++;

  if (test('assertInsideRunRoot rejects a path-traversal escape', () => {
    const runRoot = createTempDir();
    try {
      assert.throws(
        () => assertInsideRunRoot(runRoot, path.join(runRoot, '..', 'escaped.json')),
        /Refusing to write outside run root/
      );
    } finally {
      fs.rmSync(runRoot, { recursive: true, force: true });
    }
  })) passed++; else failed++;

  if (test('assertInsideRunRoot rejects an absolute path outside the run root', () => {
    const runRoot = createTempDir();
    try {
      assert.throws(
        () => assertInsideRunRoot(runRoot, path.join(os.tmpdir(), 'elsewhere.json')),
        /Refusing to write outside run root/
      );
    } finally {
      fs.rmSync(runRoot, { recursive: true, force: true });
    }
  })) passed++; else failed++;

  if (test('writeArtifacts writes exactly the expected files inside the run directory', () => {
    const parentDir = createTempDir();
    const runDir = path.join(parentDir, 'runs', 'scenario-x', 'run-1');
    try {
      const verifierResult = {
        candidates: [{
          candidate_id: 'good', decision: 'accepted', score: 1, reasons: ['ok'], rollback: 'n/a',
        }],
        promoted_candidate_id: 'good',
      };
      const written = writeArtifacts(runDir, {
        trace: { events: [] },
        report: { result: 'promoted' },
        verifierResult,
        promotedCandidate: { candidate_id: 'good', actions: ['do the thing'] },
      });

      assert.strictEqual(written.length, 4);
      for (const filePath of written) {
        assert.ok(fs.existsSync(filePath), `expected ${filePath} to exist`);
      }
      assert.ok(fs.existsSync(path.join(runDir, 'trace.json')));
      assert.ok(fs.existsSync(path.join(runDir, 'report.json')));
      assert.ok(fs.existsSync(path.join(runDir, 'verifier-result.json')));
      assert.ok(fs.existsSync(path.join(runDir, 'candidate-playbook.md')));
    } finally {
      fs.rmSync(parentDir, { recursive: true, force: true });
    }
  })) passed++; else failed++;

  if (test('writeArtifacts skips the candidate playbook when nothing was promoted', () => {
    const parentDir = createTempDir();
    const runDir = path.join(parentDir, 'runs', 'scenario-x', 'run-2');
    try {
      const written = writeArtifacts(runDir, {
        trace: { events: [] },
        report: { result: 'no_promotion' },
        verifierResult: { candidates: [], promoted_candidate_id: null },
        promotedCandidate: null,
      });
      assert.strictEqual(written.length, 3);
      assert.ok(!fs.existsSync(path.join(runDir, 'candidate-playbook.md')));
    } finally {
      fs.rmSync(parentDir, { recursive: true, force: true });
    }
  })) passed++; else failed++;

  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
