import test from 'node:test';
import assert from 'node:assert/strict';
import { createProject, validateBackup, rescanProject, LIMITS } from '../shared/project.js';
import { putFile, restoreFile } from '../shared/changes.js';
import {
  createCheckpoint,
  renameCheckpoint,
  deleteCheckpoint,
  restoreCheckpoint,
  restoreRecovery,
  startSprint,
  pauseSprint,
  resumeSprint,
  finishSprint,
  setSprintFile,
  sprintElapsed,
  sprintRemaining,
  sourceDelta,
} from '../shared/sprints.js';
import { createStorage } from '../client/src/studio/storage.js';
import { IDBFactory } from 'fake-indexeddb';

const at = (seconds) => new Date(Date.parse('2026-11-12T00:00:00Z') + seconds * 1000).toISOString();
const make = () =>
  createProject({
    name: 'Sprint fixture',
    files: [
      { path: 'app.js', content: '// TODO: finish' },
      { path: 'README.md', content: '# Starting point' },
    ],
  });
const start = (p, seconds = 0) =>
  startSprint(
    p,
    { goal: 'Save the first working flow', minutes: 15, checkpointName: `Before ${seconds}` },
    at(seconds),
  );
const backup = (p) => ({ version: 1, projects: [p], activeProjectId: p.id });
const roundTrip = (p) => validateBackup(JSON.parse(JSON.stringify(backup(p)))).projects[0];

test('starting a sprint atomically captures independent source with its name and optional mission', () => {
  const p = make();
  const mission = p.missions[0];
  const next = startSprint(
    p,
    { goal: ' One clear goal ', minutes: 30, checkpointName: 'Before work', missionId: mission.id },
    at(0),
  );
  assert.equal(next.sprints.active.goal, 'One clear goal');
  assert.equal(next.sprints.active.minutes, 30);
  assert.equal(next.sprints.active.missionTitle, mission.title);
  assert.equal(next.sprints.active.status, 'running');
  assert.equal(next.sprints.active.checkpointId, next.checkpoints[0].id);
  next.files[0].content = 'changed';
  assert.equal(next.checkpoints[0].files[0].content, '// TODO: finish');
  assert.equal(p.sprints.active, null);
  assert.equal(p.checkpoints.length, 0);
  assert.equal(next.missions[0].status, mission.status);
});

test('timestamp timer survives reload, excludes paused time, resumes and expires without finishing', () => {
  let p = start(make());
  assert.equal(sprintElapsed(p.sprints.active, Date.parse(at(60))), 60000);
  p = pauseSprint(p, at(60));
  p = roundTrip(p);
  assert.equal(sprintRemaining(p.sprints.active, Date.parse(at(600))), 14 * 60000);
  p = resumeSprint(p, at(600));
  assert.equal(sprintElapsed(p.sprints.active, Date.parse(at(660))), 120000);
  assert.equal(sprintElapsed(p.sprints.active, Date.parse(at(599))), 60000);
  assert.equal(sprintRemaining(p.sprints.active, Date.parse(at(2000))), 0);
  assert.equal(p.sprints.active.status, 'running');
  assert.equal(p.sprints.history.length, 0);
});

test('finish records outcome, notes and time without changing source or mission completion', () => {
  let p = start(make());
  p = pauseSprint(p, at(60));
  const next = finishSprint(
    p,
    { summary: 'Wired up save', nextStep: 'Add a reload test', outcome: 'continue' },
    at(200),
  );
  assert.equal(next.sprints.active, null);
  assert.equal(next.sprints.history[0].elapsedMs, 60000);
  assert.equal(next.sprints.history[0].summary, 'Wired up save');
  assert.equal(next.sprints.history[0].nextStep, 'Add a reload test');
  assert.equal(next.sprints.history[0].outcome, 'continue');
  assert.equal(next.sprints.history[0].checkpointName, 'Before 0');
  assert.deepEqual(next.files, p.files);
  assert.deepEqual(next.missions, p.missions);
  assert.deepEqual(roundTrip(next).sprints, next.sprints);
});

test('invalid session actions and duplicate starts leave the original state untouched', () => {
  const p = start(make());
  const before = JSON.stringify(p);
  assert.throws(() => start(p), /active|finish/i);
  assert.throws(() => resumeSprint(p, at(10)), /paused/i);
  assert.throws(
    () => finishSprint(p, { summary: '', nextStep: '', outcome: 'complete' }, at(10)),
    /summary|changed/i,
  );
  assert.throws(
    () => finishSprint(p, { summary: 'x', nextStep: '', outcome: 'invented' }, at(10)),
    /outcome/i,
  );
  assert.throws(() => setSprintFile(p, 'missing.js'), /file/i);
  assert.equal(JSON.stringify(p), before);
  for (const input of [
    { goal: '', minutes: 15 },
    { goal: 'x'.repeat(201), minutes: 15 },
    { goal: 'x', minutes: 60 },
  ])
    assert.throws(() => startSprint(make(), { ...input, checkpointName: 'Before' }, at(0)));
});

test('named checkpoints enforce five slots, unique bounded names, and active checkpoint protection', () => {
  let p = make();
  for (let i = 0; i < 5; i++) p = createCheckpoint(p, `Point ${i}`, at(i));
  assert.throws(() => createCheckpoint(p, 'Point 6'), /five|5/i);
  assert.throws(() => start(p), /five|5/i);
  assert.equal(p.checkpoints.length, 5);
  assert.throws(() => renameCheckpoint(p, p.checkpoints[0].id, ' point 1 '), /name|already/i);
  assert.throws(() => renameCheckpoint(p, p.checkpoints[0].id, 'x'.repeat(81)), /80|name/i);
  p = renameCheckpoint(p, p.checkpoints[0].id, 'First working version');
  assert.equal(p.checkpoints[0].name, 'First working version');
  p = deleteCheckpoint(p, p.checkpoints[0].id);
  assert.equal(p.checkpoints.length, 4);
  p = start(p);
  assert.throws(() => deleteCheckpoint(p, p.sprints.active.checkpointId), /active sprint/i);
});

test('restoration removes later additions, repairs active file, preserves notes and supports durable recovery', () => {
  let p = start(make());
  const id = p.sprints.active.checkpointId;
  p = putFile(p, { path: 'new.js', content: 'a new file' });
  p = putFile(p, { path: 'app.js', content: 'modified' });
  p = setSprintFile(p, 'new.js');
  p.missions[0].note = 'Do not lose this';
  assert.deepEqual(sourceDelta(p.files, p.checkpoints[0].files), {
    modified: 1,
    added: 0,
    removed: 1,
  });
  const restored = restoreCheckpoint(p, id, at(20));
  assert.equal(
    restored.files.some((f) => f.path === 'new.js'),
    false,
  );
  assert.equal(restored.sprints.active.filePath, restored.files[0].path);
  assert.equal(restored.sprints.active.startedAt, p.sprints.active.startedAt);
  assert.equal(restored.missions[0].note, 'Do not lose this');
  assert.deepEqual(restored.baseline, p.baseline);
  const recovered = restoreRecovery(roundTrip(restored), at(30));
  assert.deepEqual(recovered.files, p.files);
  assert.deepEqual(recovered.recovery.files, restored.files);
  assert.deepEqual(restoreRecovery(recovered, at(40)).files, restored.files);
});

test('legacy backup migration adds empty session state without discarding existing work', () => {
  const p = make();
  delete p.sprints;
  delete p.checkpoints;
  delete p.recovery;
  p.missions[0].note = 'Old notes';
  const restored = roundTrip(p);
  assert.deepEqual(restored.sprints, { active: null, history: [] });
  assert.deepEqual(restored.checkpoints, []);
  assert.equal(restored.recovery, null);
  assert.equal(restored.missions[0].note, 'Old notes');
});

test('restoring an identical checkpoint preserves the existing recovery copy', () => {
  const p = start(make());
  const id = p.checkpoints[0].id;
  const edited = putFile(p, { path: 'app.js', content: 'Work to recover' });
  const restored = restoreCheckpoint(edited, id, at(20));
  const unchanged = restoreCheckpoint(restored, id, at(30));
  assert.deepEqual(unchanged.recovery, restored.recovery);
  assert.deepEqual(restoreRecovery(unchanged, at(40)).files, edited.files);
});

test('removing an added file from Changes keeps an active sprint reloadable', () => {
  let p = start(make());
  p = setSprintFile(putFile(p, { path: 'later.js', content: 'new' }), 'later.js');
  p = restoreFile(p, 'later.js');
  assert.doesNotThrow(() => roundTrip(p));
  assert.ok(p.files.some((f) => f.path === p.sprints.active.filePath));
});

test('full active sprint, source checkpoints and recovery round-trip through IndexedDB and JSON', async () => {
  let p = start(make());
  p = putFile(p, { path: 'app.js', content: 'new work' });
  p = restoreCheckpoint(p, p.checkpoints[0].id, at(12));
  p = pauseSprint(p, at(15));
  const storage = createStorage(new IDBFactory());
  await storage.save(backup(p));
  const restored = validateBackup(JSON.parse(JSON.stringify(await storage.load()))).projects[0];
  assert.deepEqual(restored.checkpoints, p.checkpoints);
  assert.deepEqual(restored.recovery, p.recovery);
  assert.deepEqual(restored.sprints, p.sprints);
  assert.equal(restored.recovery.files[0].content, 'new work');
});

test('backup rejects corrupt snapshot paths, contents, duplicate IDs/names and missing original files', () => {
  const mutateCases = [
    (p) => p.checkpoints[0].files.push({ path: '../escape.js', content: '' }),
    (p) => p.checkpoints[0].files.push({ path: '.env', content: 'TOKEN=x' }),
    (p) => p.checkpoints[0].files.push({ path: 'key.js', content: '-----BEGIN PRIVATE KEY-----' }),
    (p) => (p.checkpoints[0].files[0].content = 'x'.repeat(LIMITS.fileBytes + 1)),
    (p) => (p.checkpoints[0].files = p.checkpoints[0].files.slice(1)),
    (p) => p.checkpoints.push(structuredClone(p.checkpoints[0])),
    (p) => p.checkpoints.push({ ...structuredClone(p.checkpoints[0]), id: 'other' }),
    (p) =>
      (p.checkpoints = Array.from({ length: 6 }, (_, i) => ({
        ...structuredClone(p.checkpoints[0]),
        id: `id${i}`,
        name: `Point ${i}`,
      }))),
  ];
  for (const mutate of mutateCases) {
    const p = start(make());
    mutate(p);
    assert.throws(() => roundTrip(p));
  }
});

test('backup rejects malformed sprint timers, references and completion records', () => {
  const mutations = [
    (s) => (s.elapsedMs = -1),
    (s) => (s.elapsedMs = 0.5),
    (s) => (s.elapsedMs = Number.MAX_SAFE_INTEGER + 1),
    (s) => (s.status = 'done'),
    (s) => (s.minutes = 60),
    (s) => (s.runningSince = 'bad'),
    (s) => (s.checkpointId = 'missing'),
    (s) => (s.filePath = '../a.js'),
    (s) => (s.filePath = 'missing.js'),
    (s) => (s.goal = 'x'.repeat(201)),
  ];
  for (const mutate of mutations) {
    const p = start(make());
    mutate(p.sprints.active);
    assert.throws(() => roundTrip(p));
  }
  const p = finishSprint(
    start(make()),
    { summary: 'Done', nextStep: '', outcome: 'complete' },
    at(5),
  );
  p.sprints.history[0].summary = 'x'.repeat(2001);
  assert.throws(() => roundTrip(p));
});

test('rescanning away a linked mission retains a valid active sprint and its mission context', () => {
  let p = make();
  const mission = p.missions.find((m) => m.id === 'todo:app.js');
  p = startSprint(
    p,
    { goal: 'Resolve TODO', minutes: 15, checkpointName: 'Before TODO', missionId: mission.id },
    at(0),
  );
  p = rescanProject(putFile(p, { path: 'app.js', content: 'done' }));
  assert.equal(
    p.missions.some((m) => m.id === mission.id),
    false,
  );
  assert.equal(roundTrip(p).sprints.active.missionTitle, mission.title);
});

test('completed history is bounded to the latest twenty sessions without evicting named checkpoints', () => {
  let p = make();
  for (let i = 0; i < 21; i++) {
    p = start(p, i * 100);
    p = finishSprint(
      p,
      { summary: `Session ${i}`, nextStep: '', outcome: 'complete' },
      at(i * 100 + 10),
    );
    p = deleteCheckpoint(p, p.checkpoints[0].id);
  }
  assert.equal(p.sprints.history.length, 20);
  assert.equal(p.sprints.history[0].summary, 'Session 20');
  assert.equal(p.sprints.history[19].summary, 'Session 1');
  assert.equal(roundTrip(p).sprints.history.length, 20);
});
