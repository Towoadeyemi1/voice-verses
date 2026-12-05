import { describe, switchPerson } from '@/lib/people';
import { usePeople } from './usePeople';
import { Avatar } from './CodePad';
import './people.css';

/**
 * Who is at the booth, in the top bar (approved mock-up docs/design/roles.html): their initials,
 * name and role, and Switch. Shown only while Ask who is at the booth is on.
 */
export const WhoChip = ({ className = '', compact }: { className?: string; compact?: boolean }) => {
  const { people, me } = usePeople();
  if (!people.enabled || !me) return null;
  return (
    <span className={`pp-who ${compact ? 'compact' : ''} ${className}`} data-who-chip title={compact ? `${me.name} · ${describe(me)}` : undefined}>
      <Avatar person={me} size={32} />
      <span className="pp-who-text" data-who-name>
        <b>{me.name}</b>
        <span className="pp-who-role"> · {describe(me)}</span>
      </span>
      <button type="button" onClick={() => switchPerson()} title="Someone else is at the booth: the screens stay as they are" data-switch>
        Switch
      </button>
    </span>
  );
};
