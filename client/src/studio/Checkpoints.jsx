import { useState } from 'react';
import { Layers3, Plus, RotateCcw } from 'lucide-react';
import { Dialog } from './ui';
import {
  createCheckpoint,
  renameCheckpoint,
  deleteCheckpoint,
  restoreCheckpoint,
  restoreRecovery,
  sourceDelta,
  suggestedCheckpointName,
} from '../../../shared/sprints.js';

export default function Checkpoints({ project, onChange, readOnly }) {
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState('');
  function show(action, item) {
    setError('');
    setDialog({ action, item });
  }
  function submit(event) {
    event.preventDefault();
    if (readOnly) return;
    const { action, item } = dialog;
    const name = new FormData(event.currentTarget).get('name');
    try {
      const actions = {
        create: () => createCheckpoint(project, name),
        rename: () => renameCheckpoint(project, item.id, name),
        remove: () => deleteCheckpoint(project, item.id),
        restore: () => restoreCheckpoint(project, item.id),
        recover: () => restoreRecovery(project),
      };
      const next = actions[action]();
      if (next === project) return;
      const messages = {
        create: 'Saved checkpoint',
        rename: 'Renamed checkpoint',
        remove: 'Removed checkpoint',
        restore: 'Restored checkpoint',
        recover: 'Restored recovery copy',
      };
      onChange(() => next, messages[action]);
      setDialog(null);
    } catch (err) {
      setError(err.message);
    }
  }
  const restoring = dialog?.action === 'restore' || dialog?.action === 'recover';
  const naming = dialog?.action === 'create' || dialog?.action === 'rename';
  const delta = restoring ? sourceDelta(project.files, dialog.item.files) : null;
  const identical = delta && delta.modified + delta.added + delta.removed === 0;
  const label = {
    create: 'Save checkpoint',
    rename: 'Rename checkpoint',
    remove: 'Remove checkpoint',
    restore: 'Restore checkpoint',
    recover: 'Restore previous source',
  };

  return (
    <section className="desk-panel checkpoint-panel">
      <header>
        <h2>
          <Layers3 size={20} /> Checkpoints
        </h2>
        <span>{project.checkpoints.length} / 5</span>
      </header>
      <p>Named copies of your project’s source files.</p>
      <button
        className="button secondary"
        disabled={readOnly || project.checkpoints.length >= 5}
        onClick={() => show('create')}
      >
        <Plus size={16} /> Save checkpoint
      </button>
      <ul className="checkpoint-list">
        {[...project.checkpoints].reverse().map((item) => {
          const protectedSlot = item.id === project.sprints.active?.checkpointId;
          return (
            <li key={item.id}>
              <strong>{item.name}</strong>
              <small>
                {item.files.length} files · {new Date(item.createdAt).toLocaleString()}
                {protectedSlot && ' · Active sprint'}
              </small>
              <div className="button-row">
                <button
                  disabled={readOnly}
                  onClick={() => show('restore', item)}
                  className="button compact secondary"
                >
                  Restore
                </button>
                <button
                  disabled={readOnly}
                  onClick={() => show('rename', item)}
                  className="button compact ghost"
                >
                  Rename
                </button>
                <button
                  disabled={readOnly || protectedSlot}
                  onClick={() => show('remove', item)}
                  className="button compact ghost"
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {project.recovery && (
        <div className="checkpoint-recovery">
          <strong>Recovery copy</strong>
          <p>Source saved before your last restore.</p>
          <button
            className="button secondary"
            disabled={readOnly}
            onClick={() => show('recover', project.recovery)}
          >
            <RotateCcw size={15} /> Restore previous source
          </button>
        </div>
      )}
      {dialog && (
        <Dialog title={label[dialog.action]} onClose={() => setDialog(null)}>
          <form className="sprint-form" onSubmit={submit}>
            {naming && (
              <label>
                Checkpoint name
                <input
                  autoFocus
                  className="text-input"
                  name="name"
                  required
                  maxLength={80}
                  defaultValue={dialog.item?.name || suggestedCheckpointName(project, 'Checkpoint')}
                />
              </label>
            )}
            {restoring && (
              <>
                <p>
                  <strong>{dialog.item.name}</strong>
                </p>
                <p>
                  {delta.modified} files replaced · {delta.added} restored · {delta.removed} removed
                </p>
                <p>
                  {identical
                    ? 'This checkpoint matches your current source.'
                    : project.recovery
                      ? 'Your current source will replace the existing recovery copy.'
                      : 'Your current source will become the recovery copy.'}
                </p>
              </>
            )}
            {dialog.action === 'remove' && (
              <p>
                Remove the named snapshot <strong>{dialog.item.name}</strong>?
              </p>
            )}
            {error && (
              <p className="inline-error" role="alert">
                {error}
              </p>
            )}
            <div className="button-row">
              <button type="button" className="button secondary" onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="button primary" disabled={readOnly || identical}>
                {label[dialog.action]}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
