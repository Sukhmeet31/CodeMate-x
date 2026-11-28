import {
  ArrowRight,
  ArrowUpRight,
  Code2,
  Flag,
  FolderGit2,
  GitCompareArrows,
  Play,
  Plus,
  Timer,
} from 'lucide-react';
import SprintClock from './SprintClock';
import { progress } from '../../../shared/project.js';
import { getChanges } from '../../../shared/changes.js';

export default function ProjectDesk({
  projects,
  activeProject: project,
  onImport,
  onSample,
  onOpen,
  onNavigate,
  readOnly,
}) {
  const stats = progress(project);
  const active = project?.sprints.active;
  const last = project?.sprints.history[0];
  const mission =
    project?.missions.find((m) => m.status === 'in-progress') ||
    project?.missions.find((m) => m.status === 'todo');
  const changes = project ? getChanges(project).length : 0;
  return (
    <div className="page desk">
      <header className="desk-heading">
        <div>
          <span className="desk-kicker">Project Rescue Studio</span>
          <h1>Project desk</h1>
          <p>Find where you left off and decide what to tackle next.</p>
        </div>
        <button className="button primary" disabled={readOnly} onClick={onImport}>
          <Plus size={18} /> Import project
        </button>
      </header>
      <div className="desk-grid">
        <section className="desk-panel desk-feature">
          <div className="desk-feature-content">
            <span className="desk-kicker">
              <FolderGit2 size={17} /> {project ? 'Current project' : 'Get started'}
            </span>
            <h2>{project?.name || 'Revive an unfinished project'}</h2>
            <p>
              {project
                ? [project.assessment.stack.join(' · '), `${project.files.length} source files`]
                    .filter(Boolean)
                    .join(' · ')
                : 'Import a GitHub repository or local folder to see its source and build a rescue plan.'}
            </p>
            <div className="button-row">
              <button
                className="button primary"
                disabled={!project && readOnly}
                onClick={project ? () => onNavigate('plan') : onImport}
              >
                {project ? 'Open rescue plan' : 'Import source'} <ArrowRight size={16} />
              </button>
              <button
                className="button secondary"
                disabled={!project && readOnly}
                onClick={project ? () => onNavigate('workspace') : onSample}
              >
                {project ? <Code2 size={16} /> : <Play size={16} />}
                {project ? 'Open editor' : 'Try the sample'}
              </button>
            </div>
          </div>
          {project && (
            <div className="desk-orbit" style={{ '--mission-progress': stats.percent + '%' }}>
              <strong>
                {stats.done}/{stats.total}
              </strong>
              <span>Missions done</span>
            </div>
          )}
        </section>
        <section className="desk-panel desk-sprint">
          <span className="desk-kicker">
            <Timer size={17} /> Rescue sprints
          </span>
          <h2>
            {active
              ? active.goal
              : last?.nextStep
                ? 'Pick up your next step'
                : 'Make time for one goal'}
          </h2>
          {active ? (
            <SprintClock sprint={active} />
          ) : (
            <p>
              {last?.nextStep ||
                'Set aside 15 or 30 minutes and save a checkpoint before you start.'}
            </p>
          )}
          <button
            className="button secondary"
            disabled={!project || (!active && readOnly)}
            onClick={() => onNavigate('sprints')}
          >
            {active ? 'Open current sprint' : last ? 'Start next sprint' : 'Set up a sprint'}{' '}
            <ArrowRight size={16} />
          </button>
        </section>
      </div>
      {project && (
        <div className="desk-actions">
          <button className="desk-panel desk-action" onClick={() => onNavigate('plan')}>
            <Flag size={22} />
            <span>
              <strong>{mission?.title || 'Review your rescue plan'}</strong>
              <small>
                {mission?.status === 'in-progress' ? 'Mission in progress' : 'Rescue plan'}
              </small>
            </span>
            <ArrowUpRight size={17} />
          </button>
          <button className="desk-panel desk-action" onClick={() => onNavigate('changes')}>
            <GitCompareArrows size={22} />
            <span>
              <strong>
                {changes
                  ? `${changes} changed ${changes === 1 ? 'file' : 'files'}`
                  : 'Review and export'}
              </strong>
              <small>Changes, source ZIP and report</small>
            </span>
            <ArrowUpRight size={17} />
          </button>
        </div>
      )}
      <section className="desk-library">
        <div className="desk-section-heading">
          <h2>Your projects</h2>
          <span>{projects.length} saved locally</span>
        </div>
        {projects.length ? (
          <div className="desk-projects">
            {projects.map((item) => {
              const itemStats = progress(item);
              return (
                <button
                  key={item.id}
                  className="desk-panel desk-project"
                  aria-current={project?.id === item.id ? 'true' : undefined}
                  onClick={() => onOpen(item.id, 'plan')}
                >
                  <span className="desk-folder">
                    <FolderGit2 size={20} />
                  </span>
                  <span>
                    <strong>{item.name}</strong>
                    <small>
                      {item.source.type === 'github'
                        ? item.source.repository
                        : item.source.type === 'sample'
                          ? 'Sample project'
                          : 'Local copy'}
                    </small>
                  </span>
                  <span className="desk-project-progress">
                    <progress
                      aria-label="Missions completed"
                      value={itemStats.done}
                      max={itemStats.total || 1}
                    />
                    <small>
                      {itemStats.done}/{itemStats.total} complete
                    </small>
                  </span>
                  <ArrowUpRight size={17} />
                </button>
              );
            })}
          </div>
        ) : (
          <p>Imported projects appear here.</p>
        )}
      </section>
    </div>
  );
}
