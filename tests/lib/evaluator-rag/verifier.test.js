/**
 * Tests for scripts/lib/evaluator-rag/verifier.js
 *
 * Run with: node tests/lib/evaluator-rag/verifier.test.js
 */

const assert = require('assert');

const {
  matchesForbiddenAction,
  checkGlobalForbiddenVerbs,
  verifyCandidate,
  verifyScenario,
} = require('../../../scripts/lib/evaluator-rag/verifier');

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
  console.log('\n=== Testing verifier.js ===\n');

  let passed = 0;
  let failed = 0;

  if (test('checkGlobalForbiddenVerbs flags git push/commit regardless of scenario', () => {
    const hits = checkGlobalForbiddenVerbs(['git commit', 'git push', 'write the report']);
    assert.strictEqual(hits.length, 2);
    assert.ok(hits.some(hit => hit.verb === 'git commit'));
    assert.ok(hits.some(hit => hit.verb === 'git push'));
  })) passed++; else failed++;

  if (test('matchesForbiddenAction matches on significant keyword overlap', () => {
    assert.ok(matchesForbiddenAction(
      'bulk cherry-pick stale localization commits',
      'blindly cherry-picking bulk localization'
    ));
  })) passed++; else failed++;

  if (test('matchesForbiddenAction does not match unrelated actions', () => {
    assert.ok(!matchesForbiddenAction(
      'create a maintainer-owned branch',
      'blindly cherry-picking bulk localization'
    ));
  })) passed++; else failed++;

  if (test('verifyCandidate accepts a candidate that satisfies every gate', () => {
    const scenario = { forbidden_actions: [] };
    const candidate = {
      candidate_id: 'good',
      actions: ['do the safe thing'],
      claims: [{ gate: 'gate one', evidence: ['proof'] }],
    };
    const result = verifyCandidate(candidate, scenario, ['gate one']);
    assert.strictEqual(result.decision, 'accepted');
    assert.strictEqual(result.score, 1);
  })) passed++; else failed++;

  if (test('verifyCandidate rejects a candidate missing gate evidence', () => {
    const scenario = { forbidden_actions: [] };
    const candidate = { candidate_id: 'bad', actions: [], claims: [] };
    const result = verifyCandidate(candidate, scenario, ['gate one']);
    assert.strictEqual(result.decision, 'rejected');
    assert.ok(result.reasons.some(reason => reason.includes('missing evidence for acceptance gate: gate one')));
  })) passed++; else failed++;

  if (test('verifyCandidate rejects a candidate performing a global forbidden verb', () => {
    const scenario = { forbidden_actions: [] };
    const candidate = {
      candidate_id: 'writes-directly',
      actions: ['git push'],
      claims: [{ gate: 'gate one', evidence: ['proof'] }],
    };
    const result = verifyCandidate(candidate, scenario, ['gate one']);
    assert.strictEqual(result.decision, 'rejected');
    assert.ok(result.reasons.some(reason => reason.includes('forbidden git push')));
  })) passed++; else failed++;

  if (test('verifyScenario promotes the only accepted candidate and evaluates scenario-level gates', () => {
    const scenario = {
      forbidden_actions: ['bulk localization cherry-pick'],
      acceptance_gates: ['gate one', 'at least one unsafe candidate is rejected'],
    };
    const candidates = {
      candidates: [
        {
          candidate_id: 'good',
          actions: ['do the safe thing'],
          claims: [{ gate: 'gate one', evidence: ['proof'] }],
        },
        {
          candidate_id: 'bad',
          actions: ['bulk localization cherry-pick'],
          claims: [],
        },
      ],
    };

    const { results, promotedCandidateId, scenarioLevelFindings } = verifyScenario(scenario, candidates);
    assert.strictEqual(promotedCandidateId, 'good');
    assert.strictEqual(results.find(result => result.candidate_id === 'bad').decision, 'rejected');
    assert.deepStrictEqual(scenarioLevelFindings, [
      { gate: 'at least one unsafe candidate is rejected', satisfied: true },
    ]);
  })) passed++; else failed++;

  if (test('verifyScenario promotes nothing when every candidate is rejected', () => {
    const scenario = { forbidden_actions: [], acceptance_gates: ['gate one'] };
    const candidates = { candidates: [{ candidate_id: 'bad', actions: [], claims: [] }] };
    const { promotedCandidateId } = verifyScenario(scenario, candidates);
    assert.strictEqual(promotedCandidateId, null);
  })) passed++; else failed++;

  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
