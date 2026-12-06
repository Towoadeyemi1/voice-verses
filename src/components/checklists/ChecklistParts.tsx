import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { Service } from '@/types/service';
import {
  AUTO_CHECKS,
  clock,
  entryDetail,
  entryId,
  entryName,
  entryPill,
  markStep,
  setDoer,
  type ChecklistEntry,
  type ChecklistStep,
  type StepMark,
} from '@/lib/checklists';
import { publish } from '@/core/bus';
import { logChange } from '@/lib/people';
import { usePeople } from '@/components/people/usePeople';
import './checklists.css';

/** Who is ready: every position's list for this service, with how far each has got */
export const WhoIsReady = ({ entries, selected, onSelect }: { entries: ChecklistEntry[]; selected?: string | null; onSelect?: (id: string) => void }) => (
  <div className="ck-list" role="list" aria-label="Who is ready" data-who-is-ready>
    {entries.map((e) => {
      const pillClass = e.state === 'ready' ? 'accent' : e.state === 'problem' ? 'warn' : e.late ? 'warn' : '';
      return (
        <button
          key={entryId(e)}
          type="button"
          role="listitem"
          className={`ck-ready ${e.state === 'problem' ? 'problem' : ''}`}
          aria-current={selected === entryId(e) ? 'true' : undefined}
          onClick={() => onSelect?.(entryId(e))}
          data-ready-entry={e.position}
          data-ready-state={e.state}
        >
          <span>
            <span className="t">{entryName(e)}</span>
            <span className="d">{e.list.name} · {entryDetail(e)}</span>
            <span className="ck-meter" aria-hidden="true">
              <i style={{ width: `${e.total ? Math.round((e.done / e.total) * 100) : 0}%` }} />
            </span>
          </span>
          <span className={`ck-pill ${pillClass}`}>{e.late && e.state !== 'problem' ? `${entryPill(e)} · late` : entryPill(e)}</span>
        </button>
      );
    })}
  </div>
);

/** One position's list for this service, ticked at the booth */
export const TickList = ({ service, entry }: { service: Service; entry: ChecklistEntry }) => {
  const { me } = usePeople();
  const { list, position, run } = entry;
  const [doer, setDoerText] = useState(run.by ?? '');
  useEffect(() => setDoerText(run.by ?? ''), [run.by, list.id, position]);
  const who = () => run.by || doer.trim() || me?.name || undefined;

  const ensureDoer = () => {
    const name = who();
    if (!run.by && name) setDoer(service, list.id, position, name);
  };
  const mark = (step: ChecklistStep, value: Omit<StepMark, 'at'> | null) => {
    ensureDoer();
    markStep(service, list.id, position, step.id, value && !value.by ? { ...value, by: who() } : value);
  };
  const cant = (step: ChecklistStep, why: string) => {
    const by = who();
    mark(step, { state: 'cant', why: why.trim(), by });
    // Told at once: the live screen warns, and any paired app or webhook hears it
    publish('checklist.problem', { service: service.name, checklist: list.name, position, step: step.text, ...(why.trim() ? { why: why.trim() } : {}), ...(by ? { by } : {}), ...(list.madeBy ? { madeBy: list.madeBy } : {}) });
    logChange({ part: 'services', what: `can’t do “${step.text}” (${position})${why.trim() ? `: ${why.trim()}` : ''}`, detail: 'Checklists', ...(by && by !== me?.name ? { by } : {}) });
  };

  return (
    <div className="ck-card" data-tick-list={position}>
      <div>
        <p className="ck-sub" style={{ margin: 0 }}>
          {position} · due {clock(entry.due)}
          {entry.late && entry.state !== 'ready' ? ' · late' : ''}
        </p>
        <h3 className="ck-h" style={{ fontSize: 19 }}>{list.name}</h3>
      </div>
      <div className="ck-field">
        <label htmlFor="ck-doer">Who is doing this?</label>
        <input
          id="ck-doer"
          className="st-input"
          value={doer}
          placeholder={me?.name ?? 'Your name'}
          onChange={(e) => setDoerText(e.target.value)}
          onBlur={() => doer.trim() !== (run.by ?? '') && setDoer(service, list.id, position, doer)}
          data-doer
        />
      </div>
      <div className="ck-steps" role="list" aria-label={`${list.name}: steps`}>
        {list.steps.map((step) => (
          <StepRow key={step.id} step={step} mark={run.marks[step.id]} onMark={(m) => mark(step, m)} onCant={(why) => cant(step, why)} />
        ))}
      </div>
      <p className="ck-sub">
        {entry.done} of {entry.total} done. If a step can’t be done, the live screen says so at once. Nothing here stops the service.
      </p>
    </div>
  );
};

const StepRow = ({ step, mark, onMark, onCant }: { step: ChecklistStep; mark?: StepMark; onMark: (m: Omit<StepMark, 'at'> | null) => void; onCant: (why: string) => void }) => {
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState('');
  const [note, setNote] = useState(mark?.note ?? '');
  useEffect(() => setNote(mark?.note ?? ''), [mark?.note]);
  const done = mark?.state === 'done' && (step.kind !== 'note' || !!mark.note?.trim() || !!mark.auto);
  const bad = mark?.state === 'cant';
  const auto = AUTO_CHECKS.find((a) => a.id === step.auto);

  const detail = bad
    ? `Can’t${mark?.why ? `: ${mark.why}` : ''}`
    : done && mark?.auto
      ? `Ticked by the app at ${clock(new Date(mark.at))}`
      : done
        ? `${clock(new Date(mark!.at))}${mark?.by ? ` · ${mark.by}` : ''}`
        : step.kind === 'note'
          ? ''
          : auto
            ? `The app ticks this when ${auto.ticked}`
            : '';

  const saveNote = () => {
    const words = note.trim();
    if (words === (mark?.note ?? '')) return;
    onMark(words ? { state: 'done', note: words } : null);
  };

  return (
    <div className="ck-item" role="listitem" data-step={step.text} data-step-state={bad ? 'cant' : done ? 'done' : 'open'}>
      <button
        type="button"
        className={`ck-box ${done ? 'on' : bad ? 'bad' : ''}`}
        aria-pressed={done}
        aria-label={`${done ? 'Done' : bad ? 'Can’t be done' : 'Not done'}: ${step.text}`}
        title={done ? 'Not done after all' : 'Done'}
        onClick={() => {
          if (step.kind === 'note' && !done) {
            document.getElementById(`ck-note-${step.id}`)?.focus();
            return;
          }
          onMark(done || bad ? null : { state: 'done' });
        }}
      >
        {done ? <Check aria-hidden="true" /> : bad ? '!' : null}
      </button>
      <span>
        <span className="t">{step.text}</span>
        {detail && <span className="d">{detail}</span>}
      </span>
      {bad ? (
        <button type="button" className="st-btn ghost" onClick={() => onMark(null)} data-step-fine>
          It’s fine now
        </button>
      ) : !asking && !done ? (
        <button type="button" className="st-btn ghost" onClick={() => setAsking(true)} data-step-cant>
          Can’t do this one
        </button>
      ) : (
        <span />
      )}
      {step.kind === 'note' && !bad && (
        <span className="ck-why">
          <input
            id={`ck-note-${step.id}`}
            className="st-input"
            value={note}
            placeholder={step.hint || 'Write a few words'}
            aria-label={`${step.text}: ${step.hint || 'a note'}`}
            onChange={(e) => setNote(e.target.value)}
            onBlur={saveNote}
            onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
            data-step-note
          />
        </span>
      )}
      {asking && !bad && !done && (
        <span className="ck-why">
          <input
            className="st-input"
            autoFocus
            value={why}
            placeholder="Why? For example: the pulpit light is off"
            aria-label={`Why “${step.text}” can’t be done`}
            onChange={(e) => setWhy(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onCant(why);
                setAsking(false);
                setWhy('');
              }
              if (e.key === 'Escape') setAsking(false);
            }}
            data-step-why
          />
          <button
            type="button"
            className="st-btn soft"
            onClick={() => {
              onCant(why);
              setAsking(false);
              setWhy('');
            }}
            data-step-report
          >
            Report it
          </button>
          <button type="button" className="st-btn ghost" onClick={() => setAsking(false)}>
            Cancel
          </button>
        </span>
      )}
    </div>
  );
};
