import { useState } from 'react';
import { ArrowRight, Flag, Timer, Layers3 } from 'lucide-react';
import { Dialog, Empty } from './ui';
import SprintClock from './SprintClock';
import Checkpoints from './Checkpoints';
import {
  startSprint,
  pauseSprint,
  resumeSprint,
  finishSprint,
  sourceDelta,
  suggestedCheckpointName,
  SPRINT_LIMITS,
} from '../../../shared/sprints.js';

export default function Sprints({ project, readOnly, onChange, onWorkspace, onImport }) {
  const [error, setError] = useState('');
  const [finishing, setFinishing] = useState(false);
  if (!project)
    return (
      <div className="page">
        <Empty
          icon={Timer}
          title="Start with a project"
          action={
            <button className="button primary" disabled={readOnly} onClick={onImport}>
              Import project
            </button>
          }
        >
          Import source to start a sprint and save your first checkpoint.
        </Empty>
      </div>
    );
  const { active, history } = project.sprints;
  const checkpoint = project.checkpoints.find((item) => item.id === active?.checkpointId);
  const delta = checkpoint && sourceDelta(checkpoint.files, project.files);
  const full = project.checkpoints.length >= SPRINT_LIMITS.checkpoints;
  function commit(transition, message) {
    if (readOnly) return false;
    try {
      const next = transition(project);
      onChange(() => next, message);
      setError('');
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }
  function start(event) {
    event.preventDefault();
    const inputs = new FormData(event.currentTarget);
    commit(
      (p) =>
        startSprint(p, {
          goal: inputs.get('goal'),
          minutes: Number(inputs.get('minutes')),
          checkpointName: inputs.get('checkpoint'),
          missionId: inputs.get('mission'),
        }),
      'Started a rescue sprint',
    );
  }
  function finish(event) {
    event.preventDefault();
    const inputs = new FormData(event.currentTarget);
    if (
      commit(
        (p) =>
          finishSprint(p, {
            summary: inputs.get('summary'),
            nextStep: inputs.get('next'),
            outcome: inputs.get('outcome'),
          }),
        'Finished a rescue sprint',
      )
    )
      setFinishing(false);
  }

  return (
    <div className="page sprint-page">
      <header className="desk-heading">
        <div>
          <span className="desk-kicker">{project.name}</span>
          <h1>Rescue sprints</h1>
          <p>Choose one goal and save a point you can come back to.</p>
        </div>
      </header>
      {error && !finishing && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      <div className="sprint-layout">
        <section className="desk-panel sprint-focus">
          {active ? (
            <>
              <div className="desk-kicker">
                <Flag size={15} /> Current sprint
              </div>
              <h2>{active.goal}</h2>
              {active.missionTitle && <p>Mission · {active.missionTitle}</p>}
              <SprintClock sprint={active} />
              <p>
                <Layers3 size={15} /> {checkpoint.name} ·{' '}
                {delta.added + delta.modified + delta.removed} file changes
              </p>
              <div className="button-row">
                <button
                  className="button primary"
                  onClick={() => onWorkspace(active.filePath, active.missionId)}
                >
                  Open sprint file <ArrowRight size={16} />
                </button>
                <button
                  className="button secondary"
                  disabled={readOnly}
                  onClick={() =>
                    active.status === 'paused'
                      ? commit(resumeSprint, 'Resumed a rescue sprint')
                      : commit(pauseSprint, 'Paused a rescue sprint')
                  }
                >
                  {active.status === 'paused' ? 'Resume timer' : 'Pause timer'}
                </button>
                <button
                  className="button secondary"
                  disabled={readOnly}
                  onClick={() => {
                    setError('');
                    setFinishing(true);
                  }}
                >
                  Finish sprint
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>Start a sprint</h2>
              {full && (
                <p role="status">
                  All five checkpoint slots are used. Remove an unused checkpoint to start.
                </p>
              )}
              <form onSubmit={start} className="sprint-form">
                <label>
                  Sprint goal
                  <input
                    name="goal"
                    className="text-input"
                    required
                    maxLength={200}
                    defaultValue={(history[0]?.nextStep || '').slice(0, 200)}
                    placeholder="e.g. Fix the empty dashboard state"
                  />
                </label>
                <fieldset className="sprint-duration">
                  <legend>Focus time</legend>
                  {[15, 30].map((minutes) => (
                    <label key={minutes}>
                      <input
                        type="radio"
                        name="minutes"
                        value={minutes}
                        defaultChecked={minutes === 15}
                      />
                      {minutes} minutes
                    </label>
                  ))}
                </fieldset>
                <label>
                  Linked mission <span>(optional)</span>
                  <select name="mission" className="text-input">
                    <option value="">No linked mission</option>
                    {project.missions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Starting checkpoint
                  <input
                    name="checkpoint"
                    className="text-input"
                    required
                    maxLength={80}
                    key={project.checkpoints.map((c) => c.name).join('\0')}
                    defaultValue={suggestedCheckpointName(project)}
                  />
                </label>
                <button className="button primary" disabled={readOnly || full}>
                  Start sprint <ArrowRight size={16} />
                </button>
              </form>
            </>
          )}
        </section>
        <Checkpoints project={project} readOnly={readOnly} onChange={onChange} />
      </div>
      {history.length > 0 && (
        <section className="desk-panel sprint-history">
          <h2>Sprint history</h2>
          {history.map((s) => (
            <details key={s.id} open={s === history[0] ? true : undefined}>
              <summary>
                <strong>{s.goal}</strong>
                <span>{s.outcome === 'complete' ? 'Goal reached' : 'More work planned'}</span>
              </summary>
              <small>
                {new Date(s.finishedAt).toLocaleString()} · {s.checkpointName} ·{' '}
                {Math.floor(s.elapsedMs / 60000)} minutes focused
              </small>
              <p>
                <strong>What changed</strong>
                <br />
                {s.summary}
              </p>
              {s.nextStep && (
                <p>
                  <strong>Next step</strong>
                  <br />
                  {s.nextStep}
                </p>
              )}
            </details>
          ))}
        </section>
      )}
      {finishing && active && (
        <Dialog title="Finish sprint" onClose={() => setFinishing(false)}>
          <form className="sprint-form" onSubmit={finish}>
            <label>
              What changed?
              <textarea className="text-input" name="summary" required maxLength={2000} rows={3} />
            </label>
            <label>
              What’s next? <span>(optional)</span>
              <textarea className="text-input" name="next" maxLength={2000} rows={2} />
            </label>
            <label>
              Outcome
              <select className="text-input" name="outcome">
                <option value="complete">Goal reached</option>
                <option value="continue">More work planned</option>
              </select>
            </label>
            {error && (
              <p className="inline-error" role="alert">
                {error}
              </p>
            )}
            <button className="button primary" disabled={readOnly}>
              Save sprint
            </button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
