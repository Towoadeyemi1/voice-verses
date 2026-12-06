import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AUTO_CHECKS, POSITIONS, cleanChecklist, removeChecklist, saveChecklist, type AutoCheck, type Checklist, type ChecklistStep } from '@/lib/checklists';
import { usePeople } from '@/components/people/usePeople';
import './checklists.css';

const DUE = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];
const stepId = () => `step-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Making or changing one checklist: who does it, for which services, by when, and its steps */
export const ChecklistEditor = ({ initial, types, onDone }: { initial: Checklist; types: string[]; onDone: () => void }) => {
  const { me } = usePeople();
  const [draft, setDraft] = useState<Checklist>(initial);
  const [newPosition, setNewPosition] = useState('');
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isNew = initial.id.startsWith('new-');
  const set = (patch: Partial<Checklist>) => setDraft((d) => ({ ...d, ...patch }));
  const setStep = (id: string, patch: Partial<ChecklistStep>) => set({ steps: draft.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const positions = [...new Set([...POSITIONS, ...draft.positions])];
  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  const save = () => {
    const clean = cleanChecklist({ ...draft, id: isNew ? undefined : draft.id, madeBy: draft.madeBy || me?.name });
    if (!clean.positions.length) return setProblem('Choose who does this list: at least one position.');
    if (!clean.steps.length) return setProblem('Add at least one step.');
    saveChecklist(clean);
    onDone();
  };

  return (
    <div className="ck-card" data-checklist-editor>
      <div className="ck-field">
        <label htmlFor="ck-name">Name</label>
        <input id="ck-name" className="st-input" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Camera before the service" data-ck-name />
      </div>

      <div className="ck-field">
        <span className="lbl" id="ck-for">For (each one ticks their own)</span>
        <div className="ck-chips" role="group" aria-labelledby="ck-for">
          {positions.map((p) => (
            <button key={p} type="button" className="ck-chip" aria-pressed={draft.positions.includes(p)} onClick={() => set({ positions: toggle(draft.positions, p) })} data-ck-position={p}>
              {p}
            </button>
          ))}
        </div>
        <div className="ck-row">
          <input className="st-input" value={newPosition} onChange={(e) => setNewPosition(e.target.value)} placeholder="Another position, e.g. Camera 3" aria-label="Another position" onKeyDown={(e) => e.key === 'Enter' && addPosition()} data-ck-new-position />
          <button type="button" className="st-btn" onClick={addPosition} disabled={!newPosition.trim()}>
            Add
          </button>
        </div>
      </div>

      <div className="ck-field">
        <span className="lbl" id="ck-types">Which services</span>
        <div className="ck-chips" role="group" aria-labelledby="ck-types">
          <button type="button" className="ck-chip" aria-pressed={!draft.types.length} onClick={() => set({ types: [] })} data-ck-type="every">
            Every service
          </button>
          {types.map((t) => (
            <button key={t} type="button" className="ck-chip" aria-pressed={draft.types.includes(t)} onClick={() => set({ types: toggle(draft.types, t) })} data-ck-type={t}>
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="ck-field">
        <label htmlFor="ck-due">Done by</label>
        <select id="ck-due" className="ck-select" value={draft.dueBefore} onChange={(e) => set({ dueBefore: Number(e.target.value) })} data-ck-due>
          {DUE.map((m) => (
            <option key={m} value={m}>
              {m === 0 ? 'The start of the service' : `${m} minutes before the start`}
            </option>
          ))}
        </select>
      </div>

      <div className="ck-field">
        <span className="lbl">Steps</span>
        <div className="ck-steps">
          {draft.steps.map((s, i) => (
            <div key={s.id} className="ck-edit-step" data-ck-step={i}>
              <input className="st-input" value={s.text} onChange={(e) => setStep(s.id, { text: e.target.value })} placeholder="What to do" aria-label={`Step ${i + 1}`} />
              <select className="ck-select" value={s.kind} onChange={(e) => setStep(s.id, { kind: e.target.value as ChecklistStep['kind'] })} aria-label={`Step ${i + 1}: a tick or a note`}>
                <option value="tick">Tick</option>
                <option value="note">A note</option>
              </select>
              <button type="button" className="st-iconbtn" title="Remove this step" aria-label={`Remove step ${i + 1}`} onClick={() => set({ steps: draft.steps.filter((x) => x.id !== s.id) })}>
                <Trash2 aria-hidden="true" />
              </button>
              <span className="more">
                {s.kind === 'note' ? (
                  <input className="st-input" value={s.hint ?? ''} onChange={(e) => setStep(s.id, { hint: e.target.value })} placeholder="What to write, e.g. Write who answered" aria-label={`Step ${i + 1}: what to write`} />
                ) : (
                  <select className="ck-select" value={s.auto ?? ''} onChange={(e) => setStep(s.id, { auto: (e.target.value || undefined) as AutoCheck | undefined })} aria-label={`Step ${i + 1}: the app ticks it`} data-ck-auto={i}>
                    <option value="">Ticked by a person</option>
                    {AUTO_CHECKS.map((a) => (
                      <option key={a.id} value={a.id}>
                        The app ticks it when {a.ticked}
                      </option>
                    ))}
                  </select>
                )}
              </span>
            </div>
          ))}
        </div>
        <div className="ck-row">
          <button type="button" className="st-btn soft" onClick={() => set({ steps: [...draft.steps, { id: stepId(), text: '', kind: 'tick' }] })} data-ck-add-step>
            <Plus aria-hidden="true" />
            Add a step
          </button>
        </div>
      </div>

      {problem && (
        <p className="ck-sub" role="alert" style={{ color: 'var(--s-warn)', fontWeight: 600 }}>
          {problem}
        </p>
      )}
      <div className="ck-row">
        <button type="button" className="st-btn primary" onClick={save} data-ck-save>
          {isNew ? 'Make this checklist' : 'Save the changes'}
        </button>
        <button type="button" className="st-btn ghost" onClick={onDone}>
          Cancel
        </button>
        {!isNew &&
          (removing ? (
            <>
              <span className="ck-sub">Remove “{initial.name}” for every service?</span>
              <button
                type="button"
                className="st-btn"
                onClick={() => {
                  removeChecklist(initial.id);
                  onDone();
                }}
                data-ck-remove-yes
              >
                Yes, remove it
              </button>
              <button type="button" className="st-btn ghost" onClick={() => setRemoving(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" className="st-btn ghost" style={{ marginLeft: 'auto' }} onClick={() => setRemoving(true)} data-ck-remove>
              Remove this checklist
            </button>
          ))}
      </div>
    </div>
  );

  function addPosition() {
    const name = newPosition.trim();
    if (!name) return;
    if (!draft.positions.includes(name)) set({ positions: [...draft.positions, name] });
    setNewPosition('');
  }
};
