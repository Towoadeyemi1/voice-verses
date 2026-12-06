import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { desktop, type HostPodcast, type SendHost } from '@/lib/desktop';
import { joinKey, READY_HOSTS, SEND_HOSTS, type PodcastPlace } from '@/lib/podcastPlaces';
import { Seg } from './kit';

/**
 * Connect a host Voice Verses sends episodes straight to (1.19.40, approved mock-up
 * docs/design/where-sermons-go.html, screen 3): its key (checked with the host before it is kept,
 * then kept by the desktop app and only ever sent there), which podcast, and as a draft or published.
 */
export function HostConnect({ place, kind, connected, onPlace, onConnected }: { place: PodcastPlace; kind: SendHost; connected: boolean; onPlace: (patch: Partial<PodcastPlace>) => void; onConnected: (on: boolean) => void }) {
  const podcast = desktop?.podcast;
  const host = READY_HOSTS[kind].name;
  const ask = SEND_HOSTS[kind];
  const [values, setValues] = useState<string[]>(() => ask.fields.map(() => ''));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [podcasts, setPodcasts] = useState<HostPodcast[] | null>(null);
  const [forgetting, setForgetting] = useState(false);
  const id = `host-${place.id}`;

  // Connected before: the podcasts there, to choose from
  useEffect(() => {
    if (!connected || podcasts || !podcast?.hostPodcasts) return;
    podcast
      .hostPodcasts(kind)
      .then(setPodcasts)
      .catch((e) => setProblem(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e)));
  }, [connected, podcasts, podcast, kind]);

  if (!podcast?.connectHost) return null;

  const connect = async () => {
    setBusy(true);
    setProblem('');
    try {
      const list = await podcast.connectHost!(kind, joinKey(values));
      setPodcasts(list);
      setValues(ask.fields.map(() => ''));
      const chosen = list.find((p) => p.id === place.podcastId) ?? list[0];
      onPlace({ podcastId: chosen.id, podcastTitle: chosen.title, publish: place.publish ?? false });
      onConnected(true);
      toast.success(`${host} is connected`, { description: list.length > 1 ? 'Choose which podcast each sermon goes to.' : `Sermons go to “${chosen.title}”.` });
    } catch (e) {
      setProblem(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e));
    } finally {
      setBusy(false);
    }
  };

  const forget = async () => {
    await podcast.forgetHost?.(kind);
    setForgetting(false);
    setPodcasts(null);
    onPlace({ podcastId: undefined, podcastTitle: undefined });
    onConnected(false);
  };

  if (!connected) {
    return (
      <div className="pd-connect" data-host-connect={kind}>
        <b className="pd-connect-h">Connect {host}</b>
        <div className="pd-fields">
          {ask.fields.map((label, i) => (
            <label key={label} className="pd-field">
              {label}
              <input
                className={`st-input ${problem ? 'bad' : ''}`}
                type={/secret|key|token/i.test(label) ? 'password' : 'text'}
                value={values[i]}
                onChange={(e) => setValues((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => e.key === 'Enter' && values.every((v) => v.trim()) && void connect()}
                placeholder={`Paste the ${label.replace(/^.*’s /, '')}`}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!problem}
                aria-describedby={problem ? `${id}-problem` : `${id}-where`}
                data-host-field={i}
              />
            </label>
          ))}
        </div>
        <p className="st-hint" id={`${id}-where`}>
          {ask.where} It is kept on this computer and only ever sent to {host}.
        </p>
        {problem && (
          <p className="st-field-problem" id={`${id}-problem`} role="alert" data-field-problem>
            {problem}
          </p>
        )}
        <button type="button" className="st-btn primary" style={{ justifySelf: 'start' }} onClick={() => void connect()} disabled={busy || values.some((v) => !v.trim())} data-connect-host={kind}>
          {busy ? `Checking with ${host}…` : 'Connect and check'}
        </button>
      </div>
    );
  }

  return (
    <div className="pd-connect" data-host-connected={kind}>
      <div className="pd-fields">
        <label className="pd-field">
          Your podcast
          <select
            className="st-input"
            value={place.podcastId ?? ''}
            onChange={(e) => {
              const p = podcasts?.find((x) => x.id === e.target.value);
              onPlace({ podcastId: p?.id, podcastTitle: p?.title });
            }}
            disabled={!podcasts}
            data-host-podcast
          >
            {!place.podcastId && <option value="">Choose the podcast</option>}
            {(podcasts ?? (place.podcastId ? [{ id: place.podcastId, title: place.podcastTitle || 'Your podcast' }] : [])).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <span className="pd-field">
          Send each sermon
          <Seg
            label={`Send each sermon to ${host}`}
            options={[
              { id: 'draft', label: 'As a draft to check' },
              { id: 'publish', label: 'Published' },
            ]}
            value={place.publish ? 'publish' : 'draft'}
            onChange={(v) => onPlace({ publish: v === 'publish' })}
          />
        </span>
      </div>
      <p className="st-hint">{place.publish ? `Published on ${host} as soon as it is sent. Podcast apps pick it up from there.` : `Waits in ${host} as a draft until someone there publishes it.`}</p>
      {problem && (
        <p className="st-field-problem" role="alert" data-field-problem>
          {problem}
        </p>
      )}
      {forgetting ? (
        <div className="flex flex-wrap items-center gap-2" data-forget-host>
          <span className="text-[13.5px]">Disconnect {host} from this computer? Its key is removed here; nothing changes at {host}.</span>
          <button type="button" className="st-btn soft" onClick={() => void forget()} data-forget-yes>
            Disconnect
          </button>
          <button type="button" className="st-btn ghost" onClick={() => setForgetting(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => setForgetting(true)} data-forget-host-ask>
          Disconnect {host}
        </button>
      )}
    </div>
  );
}
