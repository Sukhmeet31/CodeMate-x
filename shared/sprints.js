import { safePath } from './files.js';
import { checkpointFiles, sprintDate, sprintText, SPRINT_LIMITS } from './sprintValidation.js';
export { SPRINT_LIMITS } from './sprintValidation.js';

const nowISO = () => new Date().toISOString();
const state = (p) => p.sprints || { active: null, history: [] };

function checkpointName(project, name, exceptId) {
  const value = sprintText(name, SPRINT_LIMITS.name, 'Checkpoint name').trim();
  if (
    (project.checkpoints || []).some(
      (c) => c.id !== exceptId && c.name.toLowerCase() === value.toLowerCase(),
    )
  )
    throw new Error('A checkpoint with that name already exists. Choose another name.');
  return value;
}

export function suggestedCheckpointName(project, base = 'Before sprint') {
  const names = new Set((project.checkpoints || []).map((c) => c.name.toLowerCase()));
  const trimmed = base.slice(0, 70);
  let name = trimmed;
  for (let n = 2; names.has(name.toLowerCase()); n++) name = `${trimmed} (${n})`;
  return name;
}

function capture(project, name, now) {
  return {
    id: crypto.randomUUID(),
    name,
    createdAt: sprintDate(now),
    files: checkpointFiles(project.files, project.baseline),
  };
}

export function createCheckpoint(project, name, now = nowISO()) {
  const checkpoints = project.checkpoints || [];
  if (checkpoints.length >= SPRINT_LIMITS.checkpoints)
    throw new Error(
      'All five checkpoint slots are used. Remove an unused checkpoint before saving another.',
    );
  return {
    ...project,
    checkpoints: [...checkpoints, capture(project, checkpointName(project, name), now)],
  };
}

export function renameCheckpoint(project, id, name) {
  if (!project.checkpoints?.some((c) => c.id === id)) throw new Error('Checkpoint not found.');
  const value = checkpointName(project, name, id);
  return {
    ...project,
    checkpoints: project.checkpoints.map((c) => (c.id === id ? { ...c, name: value } : c)),
  };
}

export function deleteCheckpoint(project, id) {
  if (state(project).active?.checkpointId === id)
    throw new Error(
      'This checkpoint protects your active sprint. Finish the sprint before removing it.',
    );
  if (!project.checkpoints?.some((c) => c.id === id)) throw new Error('Checkpoint not found.');
  return { ...project, checkpoints: project.checkpoints.filter((c) => c.id !== id) };
}

function restoreSnapshot(project, target, now) {
  const files = checkpointFiles(target.files, project.baseline);
  const { modified, added, removed } = sourceDelta(project.files, files);
  if (modified + added + removed === 0) return project;
  const recovery = capture(
    project,
    `Before restoring ${target.name}`.slice(0, SPRINT_LIMITS.name),
    now,
  );
  return { ...reconcileSprintFile({ ...project, files }), recovery };
}

export function reconcileSprintFile(project) {
  const sprints = state(project);
  if (!sprints.active || project.files.some((f) => f.path === sprints.active.filePath))
    return project;
  return {
    ...project,
    sprints: { ...sprints, active: { ...sprints.active, filePath: project.files[0].path } },
  };
}

export function restoreCheckpoint(project, id, now = nowISO()) {
  const checkpoint = project.checkpoints?.find((c) => c.id === id);
  if (!checkpoint) throw new Error('Checkpoint not found.');
  return restoreSnapshot(project, checkpoint, now);
}

export function restoreRecovery(project, now = nowISO()) {
  if (!project.recovery) throw new Error('There is no recovery copy to restore.');
  return restoreSnapshot(project, project.recovery, now);
}

export function sourceDelta(current, target) {
  const before = new Map(current.map((f) => [f.path, f.content]));
  const after = new Map(target.map((f) => [f.path, f.content]));
  return {
    modified: target.filter((f) => before.has(f.path) && before.get(f.path) !== f.content).length,
    added: target.filter((f) => !before.has(f.path)).length,
    removed: current.filter((f) => !after.has(f.path)).length,
  };
}

export function startSprint(project, input, now = nowISO()) {
  if (state(project).active) throw new Error('Finish your active sprint before starting another.');
  const goal = sprintText(input.goal, SPRINT_LIMITS.goal, 'Sprint goal').trim();
  if (![15, 30].includes(input.minutes)) throw new Error('Choose a 15- or 30-minute sprint.');
  const mission = input.missionId ? project.missions.find((m) => m.id === input.missionId) : null;
  if (input.missionId && !mission) throw new Error('The linked mission is no longer available.');
  const next = createCheckpoint(project, input.checkpointName, now);
  const initialPath =
    mission?.evidence.find((e) => project.files.some((f) => f.path === e.path))?.path ||
    project.files.find((f) => /\.(jsx?|tsx?|py|go|rs|java|html)$/.test(f.path))?.path ||
    project.files[0].path;
  const active = {
    id: crypto.randomUUID(),
    goal,
    minutes: input.minutes,
    startedAt: sprintDate(now),
    status: 'running',
    elapsedMs: 0,
    runningSince: now,
    checkpointId: next.checkpoints.at(-1).id,
    filePath: initialPath,
    missionId: mission?.id || null,
    missionTitle: mission?.title || null,
  };
  return { ...next, sprints: { ...state(project), active } };
}

export function sprintElapsed(active, nowMs = Date.now()) {
  if (!active) return 0;
  const running =
    active.status === 'running' ? Math.max(0, nowMs - Date.parse(active.runningSince)) : 0;
  return Math.min(Number.MAX_SAFE_INTEGER, active.elapsedMs + running);
}

export function sprintRemaining(active, nowMs = Date.now()) {
  return active ? Math.max(0, active.minutes * 60000 - sprintElapsed(active, nowMs)) : 0;
}

export function pauseSprint(project, now = nowISO()) {
  const current = state(project);
  if (current.active?.status !== 'running') throw new Error('Only a running sprint can be paused.');
  sprintDate(now);
  return {
    ...project,
    sprints: {
      ...current,
      active: {
        ...current.active,
        elapsedMs: sprintElapsed(current.active, Date.parse(now)),
        status: 'paused',
        runningSince: null,
      },
    },
  };
}

export function resumeSprint(project, now = nowISO()) {
  const current = state(project);
  if (current.active?.status !== 'paused') throw new Error('Only a paused sprint can be resumed.');
  return {
    ...project,
    sprints: {
      ...current,
      active: { ...current.active, status: 'running', runningSince: sprintDate(now) },
    },
  };
}

export function setSprintFile(project, path) {
  const value = safePath(path);
  if (!project.files.some((f) => f.path === value)) throw new Error('Sprint file is missing.');
  const current = state(project);
  return current.active
    ? { ...project, sprints: { ...current, active: { ...current.active, filePath: value } } }
    : project;
}

export function finishSprint(project, input, now = nowISO()) {
  const current = state(project);
  if (!current.active) throw new Error('Start a sprint first.');
  const summary = sprintText(input.summary, SPRINT_LIMITS.note, 'What changed summary').trim();
  const nextStep = sprintText(input.nextStep, SPRINT_LIMITS.note, 'Next step', true).trim();
  if (!['complete', 'continue'].includes(input.outcome))
    throw new Error('Choose a sprint outcome.');
  const { status: _status, runningSince: _runningSince, ...session } = current.active;
  const finished = {
    ...session,
    finishedAt: sprintDate(now),
    elapsedMs: sprintElapsed(current.active, Date.parse(now)),
    summary,
    nextStep,
    outcome: input.outcome,
    checkpointName: project.checkpoints.find((c) => c.id === session.checkpointId).name,
  };
  return {
    ...project,
    sprints: {
      active: null,
      history: [finished, ...current.history].slice(0, SPRINT_LIMITS.history),
    },
  };
}
