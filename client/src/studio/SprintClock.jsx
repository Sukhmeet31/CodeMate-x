import { useEffect, useState } from 'react';
import { sprintRemaining } from '../../../shared/sprints.js';

export default function SprintClock({ sprint }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (sprint.status !== 'running') return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [sprint.status, sprint.runningSince]);
  const seconds = Math.ceil(sprintRemaining(sprint, now) / 1000);
  const label =
    seconds === 0 ? 'Time to wrap up' : sprint.status === 'paused' ? 'Paused' : 'Remaining';
  return (
    <div className="sprint-clock">
      <strong role="timer">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </strong>
      <span>{label}</span>
      <progress aria-label="Sprint time remaining" value={seconds} max={sprint.minutes * 60} />
    </div>
  );
}
