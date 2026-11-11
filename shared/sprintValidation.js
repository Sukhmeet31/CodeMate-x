import { normalizeFiles, safePath } from './files.js';

export const SPRINT_LIMITS = { checkpoints: 5, history: 20, goal: 200, name: 80, note: 2000 };

export function sprintText(value, max, label, optional = false) {
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim()))
    throw new Error(`${label} must contain ${optional ? 'up to' : '1 to'} ${max} characters.`);
  return value;
}

export function sprintDate(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
    throw new Error('Invalid sprint or checkpoint date.');
  return value;
}

export function checkpointFiles(files, baseline) {
  const result = normalizeFiles(files);
  if (result.excluded) throw new Error('Checkpoint contains unsupported or excluded source.');
  const paths = new Set(result.files.map((f) => f.path));
  if (baseline?.files.some((f) => !paths.has(f.path)))
    throw new Error('Checkpoint is missing an original source file.');
  return result.files;
}

const id = (value) => sprintText(value, 100, 'Identifier');
const elapsed = (value) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid sprint elapsed time.');
  return value;
};

function snapshot(value, baseline) {
  if (!value || typeof value !== 'object') throw new Error('Invalid checkpoint.');
  return {
    id: id(value.id),
    name: sprintText(value.name, SPRINT_LIMITS.name, 'Checkpoint name').trim(),
    createdAt: sprintDate(value.createdAt),
    files: checkpointFiles(value.files, baseline),
  };
}

function session(value) {
  if (!value || ![15, 30].includes(value.minutes)) throw new Error('Invalid sprint duration.');
  if (value.missionId !== null && (typeof value.missionId !== 'string' || !value.missionId))
    throw new Error('Invalid sprint mission link.');
  if (value.missionId === null && value.missionTitle !== null)
    throw new Error('Invalid sprint mission title.');
  return {
    id: id(value.id),
    goal: sprintText(value.goal, SPRINT_LIMITS.goal, 'Sprint goal'),
    minutes: value.minutes,
    startedAt: sprintDate(value.startedAt),
    elapsedMs: elapsed(value.elapsedMs),
    checkpointId: id(value.checkpointId),
    filePath: safePath(value.filePath),
    missionId: value.missionId === null ? null : sprintText(value.missionId, 512, 'Mission ID'),
    missionTitle:
      value.missionId === null ? null : sprintText(value.missionTitle, 300, 'Mission title'),
  };
}

export function validateSprintData(project) {
  const raw = project.checkpoints === undefined ? [] : project.checkpoints;
  if (!Array.isArray(raw) || raw.length > SPRINT_LIMITS.checkpoints)
    throw new Error('Keep up to five named checkpoints per project.');
  const checkpoints = raw.map((c) => snapshot(c, project.baseline));
  if (
    new Set(checkpoints.map((c) => c.id)).size !== checkpoints.length ||
    new Set(checkpoints.map((c) => c.name.toLowerCase())).size !== checkpoints.length
  )
    throw new Error('Duplicate checkpoint IDs or names.');
  const recovery = project.recovery == null ? null : snapshot(project.recovery, project.baseline);
  const input = project.sprints === undefined ? { active: null, history: [] } : project.sprints;
  if (!input || !Array.isArray(input.history) || input.history.length > SPRINT_LIMITS.history)
    throw new Error('Invalid sprint history.');
  let active = null;
  if (input.active !== null) {
    const value = input.active;
    const common = session(value);
    if (!['running', 'paused'].includes(value.status))
      throw new Error('Invalid active sprint status.');
    if (!checkpoints.some((c) => c.id === common.checkpointId))
      throw new Error('Active sprint checkpoint is missing.');
    if (!project.files.some((f) => f.path === common.filePath))
      throw new Error('Active sprint file is missing.');
    if (value.status === 'paused' && value.runningSince !== null)
      throw new Error('Paused sprint has a running timer.');
    active = {
      ...common,
      status: value.status,
      runningSince: value.status === 'running' ? sprintDate(value.runningSince) : null,
    };
  }
  const history = input.history.map((value) => {
    const common = session(value);
    if (!['complete', 'continue'].includes(value.outcome))
      throw new Error('Invalid sprint outcome.');
    return {
      ...common,
      finishedAt: sprintDate(value.finishedAt),
      outcome: value.outcome,
      summary: sprintText(value.summary, SPRINT_LIMITS.note, 'What changed summary'),
      nextStep: sprintText(value.nextStep, SPRINT_LIMITS.note, 'Next step', true),
      checkpointName: sprintText(value.checkpointName, SPRINT_LIMITS.name, 'Checkpoint name'),
    };
  });
  const sessionIds = [...history.map((s) => s.id), ...(active ? [active.id] : [])];
  if (new Set(sessionIds).size !== sessionIds.length) throw new Error('Duplicate sprint IDs.');
  return { checkpoints, recovery, sprints: { active, history } };
}
