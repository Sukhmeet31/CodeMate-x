import { useState } from 'react';
import { ArrowRight, FolderGit2, Play, Plus } from 'lucide-react';
import { Dialog } from './ui';

export default function QuickSwitch({
  navigation,
  projects,
  onNavigate,
  onOpen,
  onImport,
  onSample,
  readOnly,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const actions = [
    ...navigation.map(([id, label, Icon]) => ({ key: id, label, Icon, run: () => onNavigate(id) })),
    ...(!readOnly
      ? [
          { key: 'import', label: 'Import project', Icon: Plus, run: onImport },
          { key: 'sample', label: 'Try the sample project', Icon: Play, run: onSample },
        ]
      : []),
    ...projects.map((p) => ({
      key: `project:${p.id}`,
      label: p.name,
      Icon: FolderGit2,
      run: () => onOpen(p.id),
    })),
  ].filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  function run(action) {
    if (!action) return;
    onClose();
    action.run();
  }
  return (
    <Dialog title="Quick switch" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(actions[0]);
        }}
      >
        <input
          data-initial-focus
          aria-label="Search projects and actions"
          className="text-input"
          placeholder="Search projects and actions…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="quick-results">
          {actions.map(({ key, label, Icon, run: activate }) => (
            <button type="button" key={key} onClick={() => run({ run: activate })}>
              <Icon size={17} />
              <span>{label}</span>
              <ArrowRight size={14} />
            </button>
          ))}
          {!actions.length && <p>No matching projects or actions.</p>}
        </div>
      </form>
    </Dialog>
  );
}
