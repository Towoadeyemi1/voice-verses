import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Presentation } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { Button } from '@/components/ui/button';
import { Empty, Loading, Problem } from '@/components/states';
import { CONNECT_BOOTH, useBooth } from '@/hooks/use-booth';
import { desktop } from '@/lib/desktop';
import { loadSermons, newSermon, saveSermon, SERMONS_CHANGED, summary, type Sermon } from '@/lib/sermons/sermon';
import { needsSending, sendToBooth } from '@/lib/sermons/send';
import { nextSunday } from '@/lib/duplicateService';

const day = (iso: string) => (iso ? new Date(`${iso}T12:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : 'No day yet');
const ago = (iso?: string) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} minute${m === 1 ? '' : 's'} ago` : new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
};
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Where a sermon stands with the booth, in words */
export function sentWords(s: Sermon, connected: boolean): string {
  if (!s.services.length) return 'Choose its service to send it to the booth';
  if (!needsSending(s)) return `✓ Sent to the booth ${ago(s.sentAt)}`;
  return connected ? 'Sending to the booth…' : 'Goes to the booth when it is connected';
}

/**
 * My sermons (1.19.30, approved mock-up docs/design/sermon-preparation.html, screen 2): every sermon on
 * this computer, each for its day and service, what it holds, and whether the booth has it.
 */
const Sermons = () => {
  const navigate = useNavigate();
  const { status } = useBooth();
  const [sermons, setSermons] = useState<Sermon[] | null>(null);
  const [problem, setProblem] = useState(false);
  const load = () =>
    loadSermons()
      .then((l) => (setSermons(l.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))), setProblem(false)))
      .catch(() => setProblem(true));
  useEffect(() => {
    void load();
    window.addEventListener(SERMONS_CHANGED, load);
    return () => window.removeEventListener(SERMONS_CHANGED, load);
  }, []);
  // The booth is back: what changed while it wasn't goes now
  const connected = !!status?.connected;
  useEffect(() => {
    if (connected) for (const s of sermons ?? []) if (needsSending(s)) void sendToBooth(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  const create = async () => {
    const s = await saveSermon(newSermon(isoDay(nextSunday(new Date()))));
    navigate(`/sermons/${s.id}`);
  };

  return (
    <AppShell
      title="My sermons"
      subtitle="Everything is kept on this computer, and works without the internet."
      actions={
        <Button onClick={() => void create()} data-new-sermon>
          <Plus className="w-4 h-4" /> New sermon
        </Button>
      }
    >
      {desktop?.booth && status && !status.paired && (
        <div className="mb-5 rounded-2xl bg-muted/50 p-4 flex flex-wrap items-center gap-3" data-connect-banner>
          <span className="min-w-0 flex-1">
            <b className="block text-[15px]">Connect to your church’s booth</b>
            <span className="block text-sm text-muted-foreground">Once, with the code shown in the booth. Then your sermons reach their services, and Show puts them on the screens.</span>
          </span>
          <Button onClick={() => window.dispatchEvent(new Event(CONNECT_BOOTH))} data-connect-open>
            Connect
          </Button>
        </div>
      )}
      {problem ? (
        <Problem title="Your sermons didn’t load" text="This computer’s storage didn’t answer. Nothing has been lost." action={{ label: 'Try again', onClick: () => void load() }} />
      ) : !sermons ? (
        <Loading label="Loading your sermons" rows={3} />
      ) : !sermons.length ? (
        <Empty title="No sermons yet" text="Write one here: its points, the scriptures and pictures. It goes to its service in the booth, and you can show it from the pulpit." actions={[{ label: 'New sermon', onClick: () => void create(), primary: true }]} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3" data-sermons>
          {sermons.map((s) => (
            <div key={s.id} className="rounded-2xl bg-card shadow-[0_0_0_1px_hsl(var(--border))] p-4 grid gap-1.5" data-sermon={s.title}>
              <span className="justify-self-start rounded-full bg-primary/15 text-primary px-2.5 py-0.5 text-[12.5px] font-bold">{day(s.date)}</span>
              <button type="button" className="text-left" onClick={() => navigate(`/sermons/${s.id}`)}>
                <span className="block text-[17px] font-bold line-clamp-2" title={s.title}>
                  {s.title}
                </span>
                <span className="block text-[13.5px] text-muted-foreground">{s.services.length ? s.services.map((x) => `${x.name}${x.time ? ` · ${x.time}` : ''}`).join(' and ') : 'No service chosen yet'}</span>
                <span className="block text-[13.5px] text-muted-foreground">{summary(s)}</span>
                <span className="block text-[13.5px] text-muted-foreground" data-sent>
                  {sentWords(s, connected)}
                </span>
              </button>
              <div className="flex gap-2 mt-1">
                <Button size="sm" variant="secondary" onClick={() => navigate(`/sermons/${s.id}`)}>
                  Write
                </Button>
                <Button size="sm" variant="ghost" onClick={() => navigate(`/pulpit/${s.id}`)} data-open-pulpit>
                  <Presentation className="w-4 h-4" /> In the pulpit
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
};

export default Sermons;
