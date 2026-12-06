import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Plus } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { Empty, Loading, Problem } from '@/components/states';
import { ServiceStorage } from '@/lib/serviceStorage';
import type { Service } from '@/types/service';
import { pickService, todaysServices } from '@/components/live/ServicePicker';
import { knownTypes, serviceType } from '@/lib/serviceTypes';
import { runBoothCheck } from '@/lib/boothCheck';
import {
  AUTO_CHECKS,
  CHECKLISTS_CHANGED,
  CHECKLISTS_KEY,
  RUNS_KEY,
  STARTERS,
  clock,
  dueInWords,
  entriesFor,
  entryId,
  fromStarter,
  loadChecklists,
  startsAt,
  typesInWords,
  type Checklist,
} from '@/lib/checklists';
import { TickList, WhoIsReady } from '@/components/checklists/ChecklistParts';
import { ChecklistEditor } from '@/components/checklists/ChecklistEditor';
import { useLocked, usePeople } from '@/components/people/usePeople';
import '@/components/settings/settings.css';
import '@/components/checklists/checklists.css';

const DAY = 86_400_000;
const longDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** The service whose lists are shown: one chosen, else today's (the one starting or started), else the next within two weeks */
function serviceToShow(services: Service[], chosenId: string | null): Service | null {
  const own = services.filter((s) => !s.isTemplate);
  if (chosenId) {
    const chosen = own.find((s) => s.id === chosenId);
    if (chosen) return chosen;
  }
  if (todaysServices(own).length) return pickService(own, { id: null, explicit: false });
  const now = Date.now();
  return own.filter((s) => startsAt(s).getTime() > now && startsAt(s).getTime() - now < 14 * DAY).sort((a, b) => startsAt(a).getTime() - startsAt(b).getTime())[0] ?? null;
}

/**
 * Checklists before the service (1.19.39, approved mock-up docs/design/serving-teams.html, screen 9):
 * who is ready, one position's list to tick, and the lists themselves. Anyone at the booth ticks;
 * making and changing the lists is part of Services in People and roles.
 */
const Checklists = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [services, setServices] = useState<Service[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [, setTick] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<Checklist | null>(null);
  const locked = useLocked('services');
  const { me } = usePeople();

  const load = () => {
    setFailed(false);
    ServiceStorage.getServices()
      .then(setServices)
      .catch(() => setFailed(true));
  };
  useEffect(load, []);

  // Kept up to date: ticks from this window and others, and the clock
  useEffect(() => {
    const again = () => setTick((n) => n + 1);
    const storage = (e: StorageEvent) => (e.key === CHECKLISTS_KEY || e.key === RUNS_KEY) && again();
    window.addEventListener(CHECKLISTS_CHANGED, again);
    window.addEventListener('storage', storage);
    const timer = window.setInterval(again, 30_000);
    return () => {
      window.removeEventListener(CHECKLISTS_CHANGED, again);
      window.removeEventListener('storage', storage);
      window.clearInterval(timer);
    };
  }, []);

  const service = services ? serviceToShow(services, params.get('service')) : null;
  const today = !!service && new Date(service.date).toDateString() === new Date().toDateString();
  const todays = services ? todaysServices(services.filter((s) => !s.isTemplate)) : [];
  const lists = loadChecklists();
  const entries = service ? entriesFor(service, Date.now(), lists) : [];
  const types = useMemo(() => knownTypes(services ?? []), [services]);

  // What Voice Verses can see for itself ticks itself (the booth check does it, every minute)
  useEffect(() => {
    if (!service || !today) return;
    const check = () => void runBoothCheck({ service, serviceIsToday: true }).catch(() => undefined);
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, [service?.id, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = entries.find((e) => entryId(e) === selected) ?? entries.find((e) => e.state !== 'ready') ?? entries[0] ?? null;
  const start = service ? startsAt(service) : null;

  const startNew = (from?: (typeof STARTERS)[number]) => {
    const base = from ? fromStarter(from, me?.name) : { id: '', name: '', positions: [], types: [], dueBefore: 15, steps: [{ id: 'step-first', text: '', kind: 'tick' as const }], updatedAt: '' };
    setEditing({ ...base, id: `new-${Date.now()}` });
    window.setTimeout(() => document.querySelector('[data-checklist-editor]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
  };

  return (
    <AppShell
      title="Checklists"
      subtitle="Ready before the service. A leader makes each list once; the people serving tick it each time, here at the booth."
      actions={
        locked ? undefined : (
          <button type="button" className="h-10 px-4 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:brightness-95 flex items-center gap-2" onClick={() => startNew()} data-make-checklist>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Make a checklist
          </button>
        )
      }
    >
      <div className="vvs ck-page" data-checklists>
        {failed ? (
          <Problem title="The services couldn’t be read" text="Voice Verses couldn’t open this computer’s services. Nothing was changed." action={{ label: 'Try again', onClick: load }} />
        ) : !services ? (
          <Loading label="Loading the checklists" />
        ) : (
          <>
            {/* The service, and who is ready for it */}
            <section className="ck-col" aria-labelledby="ck-service">
              <div className="ck-row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <h2 id="ck-service" className="ck-h" style={{ fontSize: 20 }}>
                    {service ? `${service.name}, ${today ? 'today' : longDay(new Date(service.date))}` : 'No service is planned'}
                  </h2>
                  <p className="ck-sub">
                    {service
                      ? `${serviceType(service)}${today ? '' : ', the next service planned'}. Its lists are those for every service and those for “${serviceType(service)}”.`
                      : 'Plan a service to see who is ready for it.'}
                  </p>
                </div>
                <div className="ck-row">
                  {start && <span className="ck-pill">Starts {clock(start)}</span>}
                  {today && <span className="ck-pill">It is {clock(new Date())}</span>}
                </div>
              </div>
              {todays.length > 1 && (
                <div className="st-seg" role="group" aria-label="Today’s services">
                  {todays.map((s) => (
                    <button key={s.id} type="button" aria-pressed={s.id === service?.id} onClick={() => setParams({ service: s.id })}>
                      {s.name} {s.startTime}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {!service ? (
              <Empty icon={ClipboardCheck} title="No service is planned" text="Checklists are ticked for a service. Plan today’s service, or the next one, and its lists appear here." actions={[{ label: 'Plan a service', onClick: () => navigate('/service-planner'), primary: true }]} />
            ) : !entries.length ? (
              <Empty
                icon={ClipboardCheck}
                title={lists.length ? `No checklist is for “${serviceType(service)}”` : 'No checklists yet'}
                text={lists.length ? 'Change a checklist below to add this type of service, or make one for it.' : 'Make a list for each position at the booth: what to do before the service, and by when. Start from a ready-made one and change it to fit.'}
              />
            ) : (
              <div className="ck-two">
                <div className="ck-col">
                  <h3 className="ck-h">Who is ready</h3>
                  <WhoIsReady entries={entries} selected={current ? entryId(current) : null} onSelect={setSelected} />
                  <p className="ck-sub">Shown in the booth check on the live screen too. The service is never held up: Live works whatever the lists say.</p>
                </div>
                <div className="ck-col">{current && <TickList key={entryId(current)} service={service} entry={current} />}</div>
              </div>
            )}

            {/* The lists themselves */}
            <section className="ck-col" aria-labelledby="ck-lists" data-checklist-lists>
              <div className="ck-row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <h2 id="ck-lists" className="ck-h">The checklists</h2>
                  <p className="ck-sub">{locked ? 'You can tick any list. Changing them is for whoever looks after the services.' : 'Each is ticked by every position it is for, before every service it fits.'}</p>
                </div>
              </div>
              {!locked && editing && <ChecklistEditor key={editing.id} initial={editing} types={types} onDone={() => setEditing(null)} />}
              {!locked && !editing && (
                  <div className="ck-row" data-starters>
                    <span className="ck-sub">Start from a ready-made list:</span>
                    {STARTERS.filter((s) => !lists.some((l) => l.name === s.name)).map((s) => (
                      <button key={s.name} type="button" className="st-btn soft" onClick={() => startNew(s)} data-starter={s.name}>
                        {s.name.replace(' before the service', '')}
                      </button>
                    ))}
                    <button type="button" className="st-btn" onClick={() => startNew()}>
                      A blank list
                    </button>
                  </div>
                )}
              {lists.length > 0 && (
                <div className="ck-lists">
                  {lists
                    .filter((l) => l.id !== editing?.id)
                    .map((l) => (
                      <article key={l.id} className="ck-card" data-checklist={l.name}>
                        <div className="ck-row" style={{ justifyContent: 'space-between' }}>
                          <h3 className="ck-h" style={{ fontSize: 15.5 }}>{l.name}</h3>
                          {l.madeBy && <span className="ck-pill">Made by {l.madeBy}</span>}
                        </div>
                        <p className="ck-sub">
                          For: <b style={{ color: 'var(--s-ink)' }}>{l.positions.join(', ')}</b> · {typesInWords(l.types)} · {dueInWords(l.dueBefore)}
                        </p>
                        <ul className="ck-preview">
                          {l.steps.map((s) => (
                            <li key={s.id}>
                              <span>{s.text}</span>
                              <span className="k">{s.kind === 'note' ? 'A note' : s.auto ? `The app ticks it: ${AUTO_CHECKS.find((a) => a.id === s.auto)?.ticked}` : 'Tick'}</span>
                            </li>
                          ))}
                        </ul>
                        {!locked && (
                          <div className="ck-row">
                            <button type="button" className="st-btn" onClick={() => setEditing(l)} data-change-checklist={l.name}>
                              Change
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
};

export default Checklists;
