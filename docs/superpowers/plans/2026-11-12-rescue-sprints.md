# Rescue Sprints Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Help people complete a focused work session and resume safely from named local source checkpoints.

**Architecture:** Pure shared transitions/validation manage persisted sessions and bounded snapshots. React pages/banners render elapsed time from timestamps without per-tick storage. Existing IndexedDB, backup and public hosting stay in use.

**Tech Stack:** React 19, Node test runner, existing Monaco and IndexedDB. No new paid service, AI, package or account.

**Spec:** docs/superpowers/specs/2026-11-12-rescue-sprints-design.md

## Global Constraints

- Five named checkpoints plus one recovery per project; latest 20 completed sprints.
- Every snapshot: 120 files, 128 KiB each, 3 MiB total; original baseline paths required.
- Sprint durations 15 or 30 minutes. Goal 200 characters; checkpoint name 80; summary/next step 2000 each.
- Running time includes closed-tab time; paused time does not. Expiry is advisory.
- Existing version-1 backups migrate safely; new backups preserve full checkpoint and timer state.
- Public GitHub/main and live Site must match; no co-author attribution.

## Review Focus

- Restore removing an added file remembered by an active sprint must repair the file link (Task 1).
- Rescanning can remove a linked mission; preserve the session's mission title/ID without invalidating reload (Task 1).
- Checkpoint restore/recovery must preserve mission notes and original baseline while validating every snapshot (Task 1).
- Browser reload/hidden tab/paused state and backward clock must not produce negative or double-counted elapsed time (Task 1).
- Full checkpoint shelf, duplicate starts and malformed backup references must fail before modifying state (Task 1).

### Task 1: Persisted sessions and snapshots

**Files:** shared/files.js, shared/project.js, shared/sprints.js, shared/sprintValidation.js, tests/sprints.test.js, tests/storage.test.js.

**Interfaces:** `createCheckpoint(project,name,now?)`, `renameCheckpoint(project,id,name)`, `deleteCheckpoint(project,id)`, `restoreCheckpoint(project,id,now?)`, `restoreRecovery(project,now?)`, `startSprint(project,{goal,minutes,checkpointName,missionId?},now?)`, `pauseSprint(project,now?)`, `resumeSprint(project,now?)`, `finishSprint(project,{summary,nextStep,outcome},now?)`, `setSprintFile(project,path)` return new Project. `sprintElapsed(active,nowMs?)`, `sprintRemaining(active,nowMs?)`; `sourceDelta(currentFiles,targetFiles)` returns modified/added/removed counts. `validateSprintData(project)` returns normalized checkpoints/recovery/sprints.

- [ ] Write failing tests: original isolation; five-slot/name limits; source restore and persistent recovery; active checkpoint deletion blocked; bad snapshots/IDs/links/time fields rejected; old backup defaults; complete JSON/IndexedDB round trip; fixed-time pause/resume/reload/expiry; finish outcome/notes; history cap; unrelated state preserved; file fallback after restore; orphan mission after rescan.
- [ ] Run `node --test tests/sprints.test.js`, observe missing implementation failure.
- [ ] Extract unchanged source rules into files.js with project re-exports. Implement bounded pure transitions and backup normalization.
- [ ] Run `node --test tests/sprints.test.js tests/project.test.js tests/changes.test.js tests/storage.test.js`, expect all pass; commit.

### Task 2: Sprint and checkpoint experience

**Files:** client/src/studio/Sprints.jsx, Checkpoints.jsx, SprintStatus.jsx, sprints.css, RescueStudio.jsx, Overview.jsx, Workspace.jsx, Settings.jsx; shared/export.js and tests/export.test.js; README.md.

**Interfaces:** page receives project/onChange/onWorkspace/onImport/readOnly. Status components use shared elapsed functions and read local clock; mutation stays in existing workspace updater. Checkpoint dialogs consume shared transitions. Root remembers active sprint's selected file. Report consumes normalized sprint/checkpoint state.

- [ ] Add report regression for history/notes/active status/checkpoint names, without embedding snapshot source; run failing test.
- [ ] Build goal/duration/mission/checkpoint start form; running/paused card; finish dialog; history; named-checkpoint create/rename/delete/restore and recovery confirmation.
- [ ] Add navigation, editor focus banner and Overview resume card. Show local storage/capacity boundaries and disabled mutations in read-only tabs. Increment displayed app version to v0.3 and document behavior.
- [ ] Extend report and backup labels. Run full tests/lint/build and browser start/edit/pause/reload/resume/finish/next-step/checkpoint/recovery/backup and responsive/read-only checks; expect all pass.
- [ ] Commit, obtain independent whole-branch review and resolve material findings with regression tests.

### Task 3: Release

- [ ] Verify clean tests/lint/build, user-only commit authorship and exact merged source. Push main to GitHub.
- [ ] Package the same commit using existing Sites project; preserve public audience, deploy and smoke-test the live sprint flow. Keep the user updated.
