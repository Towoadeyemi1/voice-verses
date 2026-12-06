import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { MyChurch } from '@/lib/online/api';
import { addHousehold, calendarLink, endHousehold, households as loadHouseholds, setTogether, type Household } from '@/lib/online/planning';
import { names as loadNames } from '@/lib/online/teams';
import { desktop } from '@/lib/desktop';

const say = (e: unknown) => toast.error((e as Error).message);

/**
 * My household (D56): someone I serve together with, or apart from (one of us stays with the
 * children). Leaders keep it when they plan: apart is asked only if needed.
 */
export function HouseholdCard({ church }: { church: MyChurch }) {
  const [links, setLinks] = useState<Household[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [partner, setPartner] = useState('');
  const [together, setTogetherNew] = useState(false);
  const load = useCallback(async () => {
    try {
      const [h, n] = await Promise.all([loadHouseholds(church.churchId), loadNames(church.churchId)]);
      setLinks(h.filter((x) => x.a === church.memberId || x.b === church.memberId));
      setNames(n);
    } catch {
      setLinks([]);
    }
  }, [church.churchId, church.memberId]);
  useEffect(() => {
    void load();
  }, [load]);
  const other = (h: Household) => (h.a === church.memberId ? h.b : h.a);
  const choices = Object.entries(names)
    .filter(([id]) => id !== church.memberId && !links?.some((h) => other(h) === id))
    .sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <div className="on-card" data-online-household>
      <span className="t">My household</span>
      <span className="d">Someone you live with who serves too. Leaders keep you at the same service, or apart when one of you stays with the children.</span>
      {links?.map((h) => {
        const id = other(h);
        return (
          <div key={id} style={{ display: 'grid', gap: 8, paddingTop: 10, borderTop: '1px solid var(--s-line)' }} data-online-household-row={names[id] ?? ''}>
            <span>
              <span className="t" style={{ display: 'block' }}>
                {names[id] ?? 'Someone in your church'}
              </span>
              <span className="d" style={{ display: 'block' }}>
                {h.together ? 'At the same service where possible' : 'Not at the same service'}
              </span>
            </span>
            <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="st-seg" role="group" aria-label={`With ${names[id] ?? 'them'}`}>
                <button type="button" aria-pressed={h.together} onClick={() => void setTogether(church.memberId, id, true).then(load, say)} data-online-household-together>
                  Together
                </button>
                <button type="button" aria-pressed={!h.together} onClick={() => void setTogether(church.memberId, id, false).then(load, say)} data-online-household-apart>
                  Apart
                </button>
              </span>
              <button
                type="button"
                className="st-btn ghost"
                onClick={() => void endHousehold(church.memberId, id).then(() => (toast.success('Taken off your household'), load()), say)}
                aria-label={`Take ${names[id] ?? 'them'} off my household`}
              >
                Remove
              </button>
            </span>
          </div>
        );
      })}
      {adding ? (
        <div style={{ display: 'grid', gap: 10 }}>
          <label className="on-field">
            Who
            <select className="st-input" value={partner} onChange={(e) => setPartner(e.target.value)} data-online-household-who>
              <option value="">Choose someone</option>
              {choices.map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span className="st-seg" role="group" aria-label="When you serve">
            <button type="button" aria-pressed={!together} onClick={() => setTogetherNew(false)} data-online-household-new-apart>
              Not at the same service
            </button>
            <button type="button" aria-pressed={together} onClick={() => setTogetherNew(true)} data-online-household-new-together>
              At the same service
            </button>
          </span>
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="st-btn primary"
              disabled={!partner}
              onClick={() =>
                void addHousehold(church.memberId, partner, together).then(() => {
                  toast.success(`${names[partner]} is in your household. Your leaders keep it when they plan.`);
                  setAdding(false);
                  setPartner('');
                  void load();
                }, say)
              }
              data-online-household-save
            >
              Add to my household
            </button>
            <button type="button" className="st-btn ghost" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </span>
        </div>
      ) : (
        <button type="button" className="st-btn" style={{ justifySelf: 'start' }} disabled={links === null} onClick={() => setAdding(true)} data-online-household-add>
          Add someone
        </button>
      )}
    </div>
  );
}

/** My serving days in my phone's own calendar: a private link that keeps up by itself (D56) */
export function CalendarCard({ church }: { church: MyChurch }) {
  const [link, setLink] = useState<{ https: string; webcal: string } | null>(null);
  const [sure, setSure] = useState(false);
  const get = (fresh: boolean) =>
    calendarLink(church.churchId, fresh).then((l) => {
      setLink(l);
      return l;
    });
  const copy = async () => {
    try {
      const l = link ?? (await get(false));
      await navigator.clipboard.writeText(l.https);
      toast.success('The link is copied. In your calendar app, add a calendar “from a link” or “by URL”, and paste it.');
    } catch (e) {
      say(e);
    }
  };
  return (
    <div className="on-card" data-online-calendar-link>
      <span className="t">In your own calendar</span>
      <span className="d">Your serving days appear in your phone’s calendar and keep up when the schedule changes. The link is private: anyone with it sees your serving days.</span>
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {!desktop && (
          <button
            type="button"
            className="st-btn primary"
            onClick={() =>
              void (link ? Promise.resolve(link) : get(false)).then((l) => {
                window.location.href = l.webcal;
              }, say)
            }
            data-online-calendar-add
          >
            Add to my calendar
          </button>
        )}
        <button type="button" className={`st-btn ${desktop ? 'primary' : ''}`} onClick={() => void copy()} data-online-calendar-copy>
          Copy the link
        </button>
      </span>
      {sure ? (
        <span
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <span className="d">The old link stops working: add the new one to your calendar again.</span>
          <button
            type="button"
            className="st-btn"
            onClick={() => void get(true).then(() => (setSure(false), toast.success('A new link is made, and the old one stopped. Add it to your calendar again.')), say)}
            data-online-calendar-new-yes
          >
            Make a new link
          </button>
          <button type="button" className="st-btn ghost" onClick={() => setSure(false)}>
            Keep this one
          </button>
        </span>
      ) : (
        <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => setSure(true)} data-online-calendar-new>
          Make a new link (if someone else has it)
        </button>
      )}
      {link && (
        <code className="on-hint" style={{ overflowWrap: 'anywhere' }} data-online-calendar-url>
          {link.https}
        </code>
      )}
    </div>
  );
}
