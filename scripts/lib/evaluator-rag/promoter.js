'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Refuses to write anywhere outside the run-scoped output directory. This
 * is the hard guarantee that keeps the loop "read-only until a verifier
 * promotes a playbook" - a promoted candidate can only ever produce a new
 * file under .evaluator-rag/runs/..., never mutate skills/, agents/,
 * commands/, or the example fixtures themselves.
 */
function assertInsideRunRoot(runRoot, targetPath) {
  const resolvedRunRoot = path.resolve(runRoot);
  const resolvedTarget = path.resolve(targetPath);
  const relative = path.relative(resolvedRunRoot, resolvedTarget);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Refusing to write outside run root: ${targetPath}`);
  }
}

function buildCandidatePlaybookMarkdown(candidate, promotedResult) {
  const lines = [
    `# Candidate Playbook: ${candidate.candidate_id}`,
    '',
    `Candidate id: \`${candidate.candidate_id}\``,
    '',
    '## Verifier Decision',
    '',
    `- Decision: ${promotedResult.decision}`,
    `- Score: ${promotedResult.score}`,
    '',
    '## Reasons',
    '',
    ...promotedResult.reasons.map(reason => `- ${reason}`),
    '',
    '## Actions',
    '',
    ...(candidate.actions || []).map(action => `- ${action}`),
    '',
    '## Rollback',
    '',
    promotedResult.rollback,
    '',
  ];
  return `${lines.join('\n')}\n`;
}

function writeArtifacts(runDir, {
  trace, report, verifierResult, promotedCandidate,
}) {
  fs.mkdirSync(runDir, { recursive: true });

  const files = {
    'trace.json': `${JSON.stringify(trace, null, 2)}\n`,
    'report.json': `${JSON.stringify(report, null, 2)}\n`,
    'verifier-result.json': `${JSON.stringify(verifierResult, null, 2)}\n`,
  };

  const writtenFiles = [];
  for (const [filename, content] of Object.entries(files)) {
    const target = path.join(runDir, filename);
    assertInsideRunRoot(runDir, target);
    fs.writeFileSync(target, content, 'utf8');
    writtenFiles.push(target);
  }

  if (promotedCandidate) {
    const promotedResult = verifierResult.candidates
      .find(candidate => candidate.candidate_id === verifierResult.promoted_candidate_id);
    const playbookPath = path.join(runDir, 'candidate-playbook.md');
    assertInsideRunRoot(runDir, playbookPath);
    fs.writeFileSync(playbookPath, buildCandidatePlaybookMarkdown(promotedCandidate, promotedResult), 'utf8');
    writtenFiles.push(playbookPath);
  }

  return writtenFiles;
}

module.exports = { assertInsideRunRoot, buildCandidatePlaybookMarkdown, writeArtifacts };
