#!/usr/bin/env node

const path = require('path');
const { runScenario } = require('./lib/evaluator-rag/run-scenario');

function parseArgs(argv) {
  const args = argv.slice(2);
  const parsed = {
    scenario: null,
    format: 'text',
    help: false,
    root: path.resolve(process.env.EVALUATOR_RAG_ROOT || process.cwd()),
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--help' || arg === '-h') {
      parsed.help = true;
      continue;
    }

    if (arg === '--format') {
      parsed.format = (args[index + 1] || '').toLowerCase();
      index += 1;
      continue;
    }

    if (arg === '--root') {
      parsed.root = path.resolve(args[index + 1] || process.cwd());
      index += 1;
      continue;
    }

    if (arg.startsWith('--format=')) {
      parsed.format = arg.split('=')[1].toLowerCase();
      continue;
    }

    if (arg.startsWith('--root=')) {
      parsed.root = path.resolve(arg.slice('--root='.length));
      continue;
    }

    if (arg.startsWith('-')) {
      throw new Error(`Unknown argument: ${arg}`);
    }

    parsed.scenario = arg;
  }

  if (!['text', 'json'].includes(parsed.format)) {
    throw new Error(`Invalid format: ${parsed.format}. Use text or json.`);
  }

  return parsed;
}

function printHelp(stdout) {
  stdout.log([
    'Usage: evaluator-rag-run <scenario-id-or-path> [--format text|json] [--root path]',
    '',
    'Runs one evaluator/RAG scenario end-to-end (observe -> retrieve -> propose ->',
    'verify -> promote) and writes the trace/report/verifier-result/candidate-',
    'playbook artifact contract to .evaluator-rag/runs/<scenario-id>/<run-id>/.',
    '',
    'Read-only by construction: only reads files declared as "repo_doc"-style',
    'sources under the repo root, never fetches network sources, and only ever',
    'writes inside the run-scoped output directory.',
  ].join('\n'));
}

function renderText(result) {
  const lines = [
    `Evaluator/RAG run: ${result.scenario.scenario_id}`,
    `Result: ${result.report.result}`,
    '',
    'Candidates:',
  ];
  for (const candidate of result.verifierResult.candidates) {
    lines.push(`- ${candidate.candidate_id}: ${candidate.decision} (score ${candidate.score})`);
    for (const reason of candidate.reasons) {
      lines.push(`    - ${reason}`);
    }
  }
  lines.push('', `Promoted: ${result.promotedCandidateId || 'none'}`);
  lines.push(`Artifacts written to: ${result.runDir}`);
  return lines.join('\n');
}

function main(argv = process.argv, options = {}) {
  const stdout = options.stdout || console;
  const parsed = parseArgs(argv);

  if (parsed.help || !parsed.scenario) {
    printHelp(stdout);
    return parsed.help ? 0 : 1;
  }

  const result = runScenario(parsed.root, parsed.scenario, options.runOptions);

  if (parsed.format === 'json') {
    stdout.log(JSON.stringify({
      scenario: result.scenario,
      report: result.report,
      trace: result.trace,
      verifierResult: result.verifierResult,
      runDir: result.runDir,
    }, null, 2));
  } else {
    stdout.log(renderText(result));
  }

  return 0;
}

if (require.main === module) {
  try {
    process.exit(main());
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs, renderText, main,
};
