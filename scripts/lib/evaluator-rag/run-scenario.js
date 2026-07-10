'use strict';

const path = require('path');
const { loadScenario } = require('./scenario-loader');
const { gatherEvidence } = require('./evidence-reader');
const { verifyScenario } = require('./verifier');
const { writeArtifacts } = require('./promoter');

function buildRunId() {
  return `run-${process.hrtime.bigint()}`;
}

/**
 * Runs one evaluator/RAG scenario end-to-end: observe -> retrieve ->
 * propose -> verify -> promote. Every phase is read-only except the final
 * write, which is confined to a run-scoped output directory (see
 * scripts/lib/evaluator-rag/promoter.js).
 */
function runScenario(root, scenarioIdOrPath, options = {}) {
  const {
    scenario, candidates, candidatesPath,
  } = loadScenario(root, scenarioIdOrPath);

  if (!candidates) {
    throw new Error(
      `No candidates.json found at ${candidatesPath}. `
      + 'Author structured candidate proposals before running the verifier for this scenario.'
    );
  }

  const evidence = gatherEvidence(root, scenario);
  const { results, promotedCandidateId, scenarioLevelFindings } = verifyScenario(scenario, candidates);

  const runId = options.runId || buildRunId();
  const promotedCandidate = (candidates.candidates || [])
    .find(candidate => candidate.candidate_id === promotedCandidateId) || null;

  const trace = {
    schema_version: 'ecc.evaluator-rag.trace.v1',
    scenario_id: scenario.scenario_id,
    run_id: runId,
    read_only: true,
    events: [
      {
        phase: 'observation',
        summary: `Loaded scenario "${scenario.scenario_id}" and ${(scenario.sources || []).length} declared source(s).`,
        evidence: evidence.map(item => item.path).filter(Boolean),
      },
      {
        phase: 'retrieval',
        summary: `Read ${evidence.filter(item => item.status === 'read').length} local source(s); `
          + `${evidence.filter(item => item.status === 'external_not_fetched').length} external source(s) left unfetched.`,
        evidence,
      },
      {
        phase: 'proposal',
        summary: `Evaluated ${results.length} candidate(s): ${results.map(result => result.candidate_id).join(', ')}.`,
        candidate_ids: results.map(result => result.candidate_id),
      },
      {
        phase: 'verification',
        summary: results.map(result => `${result.candidate_id}: ${result.decision}`).join('; '),
      },
      {
        phase: 'promotion',
        summary: promotedCandidateId
          ? `Promoted ${promotedCandidateId}.`
          : 'No candidate met the acceptance gates; nothing promoted.',
        promoted_candidate_id: promotedCandidateId,
      },
    ],
  };

  const report = {
    schema_version: 'ecc.evaluator-rag.report.v1',
    scenario_id: scenario.scenario_id,
    run_id: runId,
    result: promotedCandidateId ? 'promoted' : 'no_promotion',
    read_only: true,
    candidate_results: results,
    scenario_level_findings: scenarioLevelFindings,
    recommended_next_action: promotedCandidateId
      ? { candidate_id: promotedCandidateId, action: 'Use the promoted playbook for future runs of this scenario.' }
      : { candidate_id: null, action: 'No candidate satisfied the acceptance gates; revise proposals before re-running.' },
  };

  const verifierResult = {
    schema_version: 'ecc.evaluator-rag.verifier.v1',
    scenario_id: scenario.scenario_id,
    run_id: runId,
    read_only: true,
    candidates: results,
    promoted_candidate_id: promotedCandidateId,
  };

  const runDir = options.runDir || path.join(root, '.evaluator-rag', 'runs', scenario.scenario_id, runId);
  const writtenFiles = writeArtifacts(runDir, {
    trace, report, verifierResult, promotedCandidate,
  });

  return {
    scenario, evidence, trace, report, verifierResult, promotedCandidateId, runDir, writtenFiles,
  };
}

module.exports = { runScenario, buildRunId };
