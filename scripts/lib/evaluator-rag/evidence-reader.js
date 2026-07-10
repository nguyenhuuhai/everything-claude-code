'use strict';

const fs = require('fs');
const path = require('path');

/**
 * True when `target` resolves to `root` or a descendant of it. Used to
 * reject any declared source path that tries to escape the repo root
 * (e.g. via "../../../etc/passwd") before it is ever read.
 */
function isInsideRoot(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

/**
 * Retrieval is intentionally read-only and network-free: only sources with
 * a "path" field are ever read, and only when that path stays under the
 * repo root. Sources declared as "url"/"command" (github_pr, github_actions,
 * etc.) are recorded as external-and-not-fetched rather than silently
 * dropped, so a run's evidence list is honest about what it could and could
 * not verify.
 */
function readSourceEvidence(root, source) {
  const purpose = source.purpose || null;

  if (!source.path) {
    return {
      kind: source.kind,
      path: source.url || source.command || null,
      status: 'external_not_fetched',
      purpose,
    };
  }

  const resolved = path.resolve(root, source.path);
  if (!isInsideRoot(root, resolved)) {
    return {
      kind: source.kind, path: source.path, status: 'rejected_outside_root', purpose,
    };
  }

  if (!fs.existsSync(resolved)) {
    return {
      kind: source.kind, path: source.path, status: 'missing', purpose,
    };
  }

  try {
    const content = fs.readFileSync(resolved, 'utf8');
    return {
      kind: source.kind, path: source.path, status: 'read', purpose, excerptLength: content.length,
    };
  } catch (err) {
    return {
      kind: source.kind, path: source.path, status: `unreadable: ${err.message}`, purpose,
    };
  }
}

function gatherEvidence(root, scenario) {
  return (scenario.sources || []).map(source => readSourceEvidence(root, source));
}

module.exports = { isInsideRoot, readSourceEvidence, gatherEvidence };
