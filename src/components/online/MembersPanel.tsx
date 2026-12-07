import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Loading, Problem } from '@/components/states';
import { Switch } from '@/components/ui/switch';
import type { MyChurch } from '@/lib/online/api';
import { churchPage, newPageLink, pageLink, publishedSermons, removeSermon, setPage, type ChurchPage, type Published } from '@/lib/online/members';
import { dateWords } from '@/lib/online/memberWords';

const MORNINGS = ['05:00', '05:30', '06:00', '06:30', '07:00', '07:30', '08:00', '09:00', '12:00', '18:00'];
const timeWords = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'in the morning' : h < 17 ? 'in the afternoon' : 'in the evening'}`;
};

/**
 * Members (Voice Verses Online, for admins; D60): the church's page members open on their phone,
 * its link and QR code, when each day's devotional shows, and the sermons the booth published.
 */
export function MembersPanel({ church }: { church: MyChurch }) {
  const [page, setPageState] = useState<ChurchPage | null>(null);
  const [sermons, setSermons] = useState<Published[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [qr, setQr] = useState('');
  const [sure, setSure] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([churchPage(church.churchId), publishedSermons(church.churchId)]);
      setPageState(p);
      setSermons(s);
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church.churchId]);
  useEffect(() => {
    void load();
  }, [load]);
  const link = page ? pageLink(page.code) : '';
  useEffect(() => {
    if (!link) return;
    let live = true;
    void QRCode.toDataURL(link, { errorCorrectionLevel: 'M', margin: 2, width: 264, color: { dark: '#111111', light: '#ffffff' } }).then((u) => live && setQr(u));
    return () => {
      live = false;
    };
  }, [link]);

  if (problem) return <Problem title="The church’s page couldn’t be opened" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (!page || !sermons) return <Loading label="Opening the church’s page" />;

  const change = async (c: Partial<Pick<ChurchPage, 'open' | 'morning'>>) => {
    try {
      await setPage(church.churchId, c);
      setPageState({ ...page, ...c });
      if (c.open !== undefined) toast.success(c.open ? 'Your church’s page is open to members' : 'Your church’s page is closed: the link shows nothing');
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      <div className="on-head">
        <span>
          <h1 className="on-h">Your church’s page</h1>
          <p className="on-sub">What members open on their phone and add to their home screen: this week’s devotional and every sermon. Nobody signs in to read and listen.</p>
        </span>
      </div>
      <div className="on-narrow" style={{ width: '100%', maxWidth: 720, margin: 0 }}>
        <div className="on-card" data-members-page={page.open ? 'open' : 'closed'}>
          <label className="on-switch-row" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <Switch checked={page.open} onCheckedChange={(on) => void change({ open: on })} data-members-open />
            <span>
              <span className="t" style={{ display: 'block' }}>
                {page.open ? 'Open to members' : 'Closed'}
              </span>
              <span className="d">{page.open ? 'Anyone with the link or QR code can read and listen.' : 'The link shows nothing until you open it. The booth can still publish.'}</span>
            </span>
          </label>
          <div className="on-share">
            <span className="on-qr">{qr && <img src={qr} alt={`QR code for ${church.name}’s page`} />}</span>
            <span>
              <span className="t" style={{ display: 'block' }}>
                The link to your church’s page
              </span>
              <span className="d">On the screen at the end of the service, or in the bulletin. Members scan it, then Add to my home screen.</span>
              <span className="d" style={{ display: 'block', wordBreak: 'break-all', marginTop: 6 }} data-members-link>
                {link}
              </span>
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="st-btn"
              onClick={() =>
                void navigator.clipboard?.writeText(link).then(
                  () => toast.success('The link is copied'),
                  () => toast.error('Couldn’t copy. Select the link and copy it.'),
                )
              }
              data-members-copy
            >
              Copy the link
            </button>
            <a className="st-btn ghost" href={link} target="_blank" rel="noreferrer">
              Open it
            </a>
            {sure === 'link' ? (
              <button
                type="button"
                className="st-btn"
                onClick={() =>
                  void newPageLink(church.churchId).then(
                    (code) => (setPageState({ ...page, code }), setSure(null), toast.success('A new link: the old one stops working')),
                    (e) => toast.error((e as Error).message),
                  )
                }
                data-members-new-link-yes
              >
                Make a new link (the old one stops working)
              </button>
            ) : (
              <button type="button" className="st-btn link" onClick={() => setSure('link')} data-members-new-link>
                Make a new link
              </button>
            )}
          </div>
        </div>

        <div className="on-card">
          <span className="t">Each day’s devotional</span>
          <label className="on-field">
            Shows on members’ phones at
            <select className="st-input" value={page.morning} onChange={(e) => void change({ morning: e.target.value })} data-members-morning>
              {(MORNINGS.includes(page.morning) ? MORNINGS : [...MORNINGS, page.morning].sort()).map((t) => (
                <option key={t} value={t}>
                  {timeWords(t)}
                </option>
              ))}
            </select>
          </label>
          <span className="d">Never before its morning, in your church’s time. The booth publishes the week after the service, from After the service.</span>
        </div>

        <div className="on-card" data-members-published>
          <span className="t">Published</span>
          {!sermons.length ? (
            <span className="d">Nothing yet. After the service, the booth checks the sermon and the week’s devotional, then Publish the week puts them here.</span>
          ) : (
            sermons.map((s) => (
              <div key={s.id} className="on-person" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto', padding: '12px 0' }} data-members-published-sermon={s.title}>
                <span>
                  <span className="t">{s.title}</span>
                  <span className="d" style={{ display: 'block' }}>
                    {dateWords(s.preachedAt)} · {s.days ? `${s.days} ${s.days === 1 ? 'day' : 'days'} of devotional` : 'the sermon only'}
                  </span>
                </span>
                {sure === s.id ? (
                  <button
                    type="button"
                    className="st-btn"
                    onClick={() =>
                      void removeSermon(s).then(
                        () => (setSure(null), toast.success(`${s.title} is off your church’s page`), void load()),
                        (e) => toast.error((e as Error).message),
                      )
                    }
                    data-members-remove-yes
                  >
                    Take it off the page
                  </button>
                ) : (
                  <button type="button" className="st-btn link" onClick={() => setSure(s.id)} data-members-remove>
                    Remove
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
