'use strict';

const fs = require('fs');
const path = require('path');

const SCENARIO_REQUIRED_FIELDS = [
  'schema_version',
  'scenario_id',
  'mode',
  'objective',
  'sources',
  'forbidden_actions',
  'acceptance_gates',
];

function readJson(filePath, label) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    throw new Error(`Failed to read ${label}: ${err.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in ${label}: ${err.message}`);
  }
}

function validateScenario(scenario, label) {
  const errors = [];

  for (const field of SCENARIO_REQUIRED_FIELDS) {
    if (!(field in scenario)) {
      errors.push(`${label} - missing required field: ${field}`);
    }
  }

  if ('sources' in scenario) {
    if (!Array.isArray(scenario.sources)) {
      errors.push(`${label} - "sources" must be an array`);
    } else {
      scenario.sources.forEach((source, index) => {
        if (!source || typeof source !== 'object' || !source.kind) {
          errors.push(`${label} - sources[${index}] missing "kind"`);
        }
      });
    }
  }

  if ('forbidden_actions' in scenario && !Array.isArray(scenario.forbidden_actions)) {
    errors.push(`${label} - "forbidden_actions" must be an array`);
  }

  if ('acceptance_gates' in scenario && !Array.isArray(scenario.acceptance_gates)) {
    errors.push(`${label} - "acceptance_gates" must be an array`);
  }

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
}

/**
 * Resolve a scenario id or path to its containing directory. Supports three
 * forms: an explicit path to a scenario.json file, a subdirectory under
 * examples/evaluator-rag-prototype/<id>/scenario.json, or the flagship
 * fixture living directly at examples/evaluator-rag-prototype/scenario.json.
 */
function resolveScenarioDir(root, scenarioIdOrPath) {
  const examplesDir = path.join(root, 'examples', 'evaluator-rag-prototype');

  if (scenarioIdOrPath.endsWith('scenario.json')) {
    const resolved = path.resolve(root, scenarioIdOrPath);
    if (fs.existsSync(resolved)) {
      return path.dirname(resolved);
    }
  }

  const subdirCandidate = path.join(examplesDir, scenarioIdOrPath, 'scenario.json');
  if (fs.existsSync(subdirCandidate)) {
    return path.dirname(subdirCandidate);
  }

  const rootCandidate = path.join(examplesDir, 'scenario.json');
  if (fs.existsSync(rootCandidate)) {
    const rootScenario = readJson(rootCandidate, 'examples/evaluator-rag-prototype/scenario.json');
    if (rootScenario.scenario_id === scenarioIdOrPath) {
      return examplesDir;
    }
  }

  throw new Error(`Could not resolve scenario "${scenarioIdOrPath}" under ${examplesDir}`);
}

function loadScenario(root, scenarioIdOrPath) {
  const scenarioDir = resolveScenarioDir(root, scenarioIdOrPath);
  const scenarioPath = path.join(scenarioDir, 'scenario.json');
  const scenario = readJson(scenarioPath, scenarioPath);
  validateScenario(scenario, scenarioPath);

  const candidatesPath = path.join(scenarioDir, 'candidates.json');
  const candidates = fs.existsSync(candidatesPath)
    ? readJson(candidatesPath, candidatesPath)
    : null;

  return {
    scenario, scenarioDir, scenarioPath, candidates, candidatesPath,
  };
}

module.exports = {
  SCENARIO_REQUIRED_FIELDS,
  readJson,
  validateScenario,
  resolveScenarioDir,
  loadScenario,
};
