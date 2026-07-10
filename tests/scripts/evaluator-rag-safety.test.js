/**
 * Static safety guard for the evaluator/RAG harness-loop engine.
 *
 * The engine is documented as read-only and network-free (see
 * docs/architecture/evaluator-rag-prototype.md). This test asserts that
 * guarantee directly against the engine's own source, so a future edit
 * that adds a network call or a mutating git/gh invocation fails CI
 * instead of silently widening the loop's blast radius.
 *
 * Run with: node tests/scripts/evaluator-rag-safety.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.join(__dirname, '..', '..');
const ENGINE_FILES = [
  path.join(REPO_ROOT, 'scripts', 'evaluator-rag-run.js'),
  path.join(REPO_ROOT, 'scripts', 'lib', 'evaluator-rag', 'scenario-loader.js'),
  path.join(REPO_ROOT, 'scripts', 'lib', 'evaluator-rag', 'evidence-reader.js'),
  path.join(REPO_ROOT, 'scripts', 'lib', 'evaluator-rag', 'verifier.js'),
  path.join(REPO_ROOT, 'scripts', 'lib', 'evaluator-rag', 'promoter.js'),
  path.join(REPO_ROOT, 'scripts', 'lib', 'evaluator-rag', 'run-scenario.js'),
];

// These check for the *capability* to shell out or reach the network, not
// for literal command text - verifier.js legitimately contains strings like
// "git push" as detection patterns for candidate actions, so matching on
// those substrings directly would flag the detector for detecting them.
// Without child_process/http/https/fetch, there is no way for this code to
// invoke git, gh, or npm at all, mutating or otherwise.
const FORBIDDEN_PATTERNS = [
  { pattern: /require\(['"]https?['"]\)/, label: 'network module (http/https)' },
  { pattern: /require\(['"]child_process['"]\)/, label: 'child_process (would allow shelling out to git/gh/npm)' },
  { pattern: /\bfetch\(/, label: 'fetch()' },
];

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

function runTests() {
  console.log('\n=== Testing evaluator-rag engine safety guarantees ===\n');

  let passed = 0;
  let failed = 0;

  for (const filePath of ENGINE_FILES) {
    const relativePath = path.relative(REPO_ROOT, filePath);

    if (test(`${relativePath} exists`, () => {
      assert.ok(fs.existsSync(filePath), `expected ${filePath} to exist`);
    })) passed++; else failed++;

    if (test(`${relativePath} contains no network calls or mutating git/gh invocations`, () => {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const { pattern, label } of FORBIDDEN_PATTERNS) {
        assert.ok(!pattern.test(content), `${relativePath} contains forbidden ${label}`);
      }
    })) passed++; else failed++;
  }

  if (test('promoter.js writes only through the run-root-guarded path', () => {
    const content = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'lib', 'evaluator-rag', 'promoter.js'), 'utf8');
    assert.ok(content.includes('assertInsideRunRoot'), 'expected writeArtifacts to call assertInsideRunRoot');
  })) passed++; else failed++;

  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
