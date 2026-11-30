import { useState } from 'react';
import { AlertTriangle, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ago, usePlanningCenter } from '@/hooks/use-planning-center';
import { bringIn, bringInChanges, notNow, readChanges, APP, type Change } from '@/lib/planningCenter/sync';
import type { Service } from '@/types/service';

const WORD: Record<Change['kind'], { label: string; className: string }> = {
  added: { label: 'Added', className: 'text-[hsl(var(--next))]' },
  changed: { label: 'Changed', className: 'text-primary' },
  removed: { label: 'Removed', className: 'text-muted-foreground' },
  kept: { label: 'Kept', className: 'text-muted-foreground' },
  yours: { label: 'Yours', className: 'text-primary' },
};

/** What changed, one line each, with the kind of change in words (never by colour alone) */
function ChangeList({ changes, onTheirs }: { changes: Change[]; onTheirs?: (itemId: string) => void }) {
  return (
    <ul className="m-0 mt-2 p-0 list-none rounded-xl bg-background/40 divide-y divide-border/60" data-pco-changes>
      {changes.map((c, i) => (
        <li key={i} className="grid grid-cols-[76px_minmax(0,1fr)_auto] gap-3 items-center px-3 py-2 text-sm">
          <span className={`text-[12px] font-bold uppercase tracking-wide ${WORD[c.kind].className}`}>{WORD[c.kind].label}</span>
          <span className="min-w-0">{c.text}</span>
          {c.kind === 'yours' && c.itemId && onTheirs ? (
            <Button size="sm" variant="ghost" onClick={() => onTheirs(c.itemId!)}>
              Use Planning Center’s
            </Button>
          ) : (
            <span />
          )}
        </li>
      ))}
    </ul>
  );
}

const minutesBefore = (startsAt: string) => Math.round((Date.parse(startsAt) - Date.now()) / 60_000);

/**
 * Planning Center on the Services page (1.19.27, approved mock-up): changes waiting for "Bring them in"
 * (from an hour before a service, or always when the church chose "When I choose"), changes that
 * came in by themselves, and plans to bring in when the church chooses.
 */
export function PlanningCenterNotices({ services, onShow }: { services: Service[]; onShow: (date: Date) => void }) {
  const [state, checking] = usePlanningCenter();
  const [busy, setBusy] = useState<string | null>(null);
  const navigate = useNavigate();
  if (!state.connected) return null;
  const byId = new Map(services.map((s) => [s.id, s]));

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      toast.error('That didn’t come in', { description: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const waiting = Object.entries(state.waiting).filter(([id, w]) => byId.has(id) && !w.notNow);
  const changed = Object.entries(state.changed).filter(([id]) => byId.has(id));
  return (
    <div className="space-y-3" data-pco-notices>
      {waiting.map(([id, w]) => {
        const left = minutesBefore(w.startsAt);
        const why = state.mode === 'choose' ? 'You chose to bring Planning Center’s plans in yourself.' : left > 0 ? `It is ${left >= 90 ? `${Math.round(left / 60)} hours` : `${left} minutes`} before the service, so the changes wait for you.` : 'The service has started, so the changes wait for you.';
        return (
          <div key={id} className="rounded-xl bg-muted/60 p-4" role="status" data-pco-waiting={w.name}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-primary/15 text-primary grid place-items-center font-bold text-sm flex-shrink-0">{w.changes.length}</span>
              <span className="min-w-0 flex-1">
                <b className="block text-[15px]">Planning Center changed {w.name}</b>
                <span className="block text-sm text-muted-foreground">{why}</span>
              </span>
              <Button onClick={() => run(id, () => bringInChanges(id), `${w.name}: the changes came in`)} disabled={busy === id} data-pco-bring-changes>
                {busy === id ? 'Bringing them in…' : 'Bring them in'}
              </Button>
              <Button variant="ghost" onClick={() => notNow(id)}>
                Not now
              </Button>
            </div>
            <ChangeList changes={w.changes} onTheirs={(itemId) => run(id, () => bringInChanges(id, new Set([itemId])), 'Planning Center’s version came in')} />
          </div>
        );
      })}

      {changed.map(([id, c]) => {
        const s = byId.get(id)!;
        return (
          <div key={id} className="rounded-xl bg-muted/40 p-4" data-pco-changed={s.name}>
            <div className="flex flex-wrap items-center gap-3">
              <CalendarDays className="w-5 h-5 text-muted-foreground flex-shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <b className="block text-[15px]">
                  {s.name} · {s.startTime}: changes came in from Planning Center
                </b>
                <span className="block text-sm text-muted-foreground">{ago(c.at)}</span>
              </span>
              <Button variant="ghost" onClick={() => onShow(new Date(s.date))}>
                Show the service
              </Button>
              <Button variant="secondary" onClick={() => readChanges(id)}>
                OK
              </Button>
            </div>
            <ChangeList changes={c.changes} onTheirs={(itemId) => run(id, () => bringInChanges(id, new Set([itemId])), 'Planning Center’s version came in')} />
          </div>
        );
      })}

      {state.mode === 'choose' && state.available.length > 0 && (
        <div className="rounded-xl bg-muted/40 p-4" data-pco-available>
          <b className="block text-[15px]">From Planning Center</b>
          <span className="block text-sm text-muted-foreground">Plans for the next 2 weeks. Bring in the ones you want.</span>
          <ul className="m-0 mt-2 p-0 list-none divide-y divide-border/60">
            {state.available.map((a) => (
              <li key={a.key} className="flex flex-wrap items-center gap-3 py-2" data-pco-plan={a.name}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {a.name} · {new Date(a.startsAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, {new Date(a.startsAt).toTimeString().slice(0, 5)}
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    {[a.title, `${a.items} item${a.items === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Button size="sm" onClick={() => run(a.key, async () => onShow(new Date((await bringIn(a.key)).date)), `${a.name} came in`)} disabled={busy === a.key}>
                  {busy === a.key ? 'Bringing it in…' : 'Bring in'}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {state.problem && (
        <div className="rounded-xl bg-[hsl(var(--warning)/0.14)] px-4 py-3 flex flex-wrap items-center gap-3" role="alert" data-pco-problem>
          <AlertTriangle className="w-5 h-5 text-[hsl(38_92%_60%)]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <b className="block text-sm">Planning Center didn’t answer the last check</b>
            <span className="block text-[13px] text-muted-foreground">{state.problem.text}</span>
          </span>
          <Button variant="secondary" size="sm" onClick={() => navigate('/settings?pane=planningcenter')} disabled={checking}>
            Open Planning Center settings
          </Button>
        </div>
      )}
    </div>
  );
}

/** Under a service from Planning Center: what came in, and what needs a look (e.g. a song with no words) */
export function CameFromPlanningCenter({ service }: { service: Service }) {
  const navigate = useNavigate();
  if (service.from?.app !== APP) return null;
  const attention = service.from.attention ?? [];
  return (
    <div className={`mt-3 rounded-xl px-3.5 py-3 ${attention.length ? 'bg-[hsl(var(--warning)/0.14)]' : 'bg-background/40'}`} data-pco-came>
      <span className="block text-sm font-semibold">
        Came in from Planning Center {ago(service.from.receivedAt)}
        {service.from.summary ? `: ${service.from.summary}` : ''}
      </span>
      {attention.map((a, i) => (
        <span key={i} className="flex flex-wrap items-center gap-2 mt-1.5 text-[13px] text-muted-foreground" data-pco-attention>
          <AlertTriangle className="w-4 h-4 text-[hsl(38_92%_60%)] flex-shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{a.text}</span>
          {a.song && (
            <Button size="sm" variant="secondary" onClick={() => navigate(`/media-library?song=${encodeURIComponent(a.song!)}`)} data-pco-add-words>
              Add its words
            </Button>
          )}
        </span>
      ))}
    </div>
  );
}

