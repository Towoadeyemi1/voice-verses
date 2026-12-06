import { CSSProperties, useEffect, useState } from 'react';
import { loadRunSheet, mmss, onRunSheet, RunSheet, runSheetView } from '@/lib/runSheet';

/** Follows the run sheet the live screen writes, and the clock (each second). */
export function useRunSheet(): { sheet: RunSheet | null; now: number } {
  const [sheet, setSheet] = useState<RunSheet | null>(loadRunSheet);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => onRunSheet(setSheet), []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return { sheet, now };
}

// Approved mock-up: docs/design/church-online.html, screen 1. Always dark: it is a screen in a dark room.
const CSS = `
.rsx { box-sizing: border-box; width: 1920px; height: 1080px; padding: 50px; display: grid; grid-template-columns: 1.25fr 1fr; grid-template-rows: minmax(0, 1fr); gap: 44px; overflow: hidden;
  background: radial-gradient(120% 120% at 0% 0%, #1d1626, #0b0a0d 60%); color: #f4f1f6; font-family: Figtree, -apple-system, "Segoe UI", system-ui, sans-serif; }
.rsx * { box-sizing: border-box; }
.rsx-now { display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; gap: 30px; min-width: 0; min-height: 0; }
.rsx-air { display: inline-flex; align-items: center; gap: 14px; justify-self: start; padding: 12px 26px; border-radius: 999px; background: hsl(3 80% 46%); color: #fff; font-weight: 900; letter-spacing: .12em; font-size: 30px; }
.rsx-air i { width: 18px; height: 18px; border-radius: 50%; background: #fff; }
.rsx-air.wait { background: #2a2530; color: #f4f1f6; }
.rsx-title { font-size: 104px; font-weight: 800; letter-spacing: -.03em; line-height: 1.02; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.rsx-about { display: block; margin-top: 18px; font-size: 36px; color: #c9c2cf; line-height: 1.3; }
.rsx-ring { justify-self: start; align-self: center; width: 400px; height: 400px; border-radius: 50%; display: grid; place-items: center; }
.rsx-ring > span { width: 82%; height: 82%; border-radius: 50%; background: #0f0d12; display: grid; place-items: center; text-align: center; }
.rsx-ring b { display: block; font-size: 96px; font-variant-numeric: tabular-nums; letter-spacing: -.02em; line-height: 1; }
.rsx-ring small { display: block; margin-top: 10px; font-size: 26px; color: #c9c2cf; }
.rsx-ring.over b { color: #ffb340; }
.rsx-foot { display: flex; gap: 22px 48px; align-items: baseline; flex-wrap: wrap; font-size: 30px; color: #c9c2cf; }
.rsx-foot b { color: #fff; font-variant-numeric: tabular-nums; font-size: 46px; margin-left: 10px; }
.rsx-foot .ahead { color: #30d158; font-weight: 700; } .rsx-foot .behind { color: #ffb340; font-weight: 700; }
.rsx-list { display: grid; align-content: start; gap: 12px; min-width: 0; min-height: 0; overflow: hidden; }
.rsx-list h4 { margin: 0 0 6px; font-size: 28px; color: #b2abb7; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rsx-item { display: grid; grid-template-columns: 110px minmax(0,1fr) auto; gap: 20px; align-items: center; padding: 12px 22px; border-radius: 18px; font-size: 31px; background: rgba(255,255,255,.05); }
.rsx-item .t { font-variant-numeric: tabular-nums; color: #b2abb7; }
.rsx-item .n { font-weight: 700; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rsx-item .w { display: block; font-weight: 500; color: #b2abb7; font-size: 25px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rsx-item .s { font-weight: 900; letter-spacing: .1em; font-size: 24px; white-space: nowrap; }
.rsx-item.done { background: none; color: #b2abb7; box-shadow: inset 5px 0 0 rgba(255,255,255,.18); } .rsx-item.done .n { font-weight: 600; } .rsx-item.done .s { color: #b2abb7; font-weight: 600; letter-spacing: 0; }
.rsx-item.on { background: rgba(255,69,58,.16); box-shadow: inset 6px 0 0 #ff453a; } .rsx-item.on .s { color: #ff6b62; }
.rsx-item.next { background: rgba(48,209,88,.12); box-shadow: inset 6px 0 0 #30d158; } .rsx-item.next .s { color: #30d158; }
.rsx-more { font-size: 26px; color: #b2abb7; padding: 4px 22px; }
.rsx-serving { display: grid; gap: 4px; margin-top: 8px; padding: 12px 22px; border-radius: 18px; background: rgba(255,255,255,.05); font-size: 24px; color: #c9c2cf; }
.rsx-serving b { color: #f4f1f6; font-weight: 700; }
.rsx-serving span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rsx-empty { grid-column: 1 / -1; display: grid; place-items: center; text-align: center; font-size: 44px; color: #c9c2cf; }
.rsx-empty b { display: block; color: #fff; font-size: 72px; margin-bottom: 18px; }
`;

const MAX_ROWS = 7;

/** The line under a part's name: what it holds, else its section; never its own name again */
const subOf = (p: { name: string; about: string; section: string } | null | undefined) =>
  !p ? '' : p.about && p.about !== p.name ? p.about : p.section !== p.name ? p.section : '';

/** The run sheet, drawn at 1920×1080 (the caller scales it to the screen). */
export function RunSheetScreen({ sheet, now, style }: { sheet: RunSheet | null; now: number; style?: CSSProperties }) {
  if (!sheet || !sheet.parts.length) {
    return (
      <div className="rsx" style={style} data-run-sheet="empty">
        <style>{CSS}</style>
        <div className="rsx-empty"><span><b>Run sheet</b>The order of service appears here when the booth opens today’s service.</span></div>
      </div>
    );
  }
  const view = runSheetView(sheet, now);
  // Fit the list: the last two done, the part on air, then what follows
  const on = view.rows.findIndex((r) => r.state === 'on');
  const serving = (sheet.serving ?? []).slice(0, 3);
  const most = MAX_ROWS - (serving.length ? 1 + Math.floor(serving.length / 2) : 0);
  const from = Math.max(0, Math.min(on - 2, view.rows.length - most));
  const shown = view.rows.slice(from, from + most);
  const later = view.rows.length - (from + shown.length);
  const over = view.left !== null && view.left < 0;
  const ringFill = over ? 100 : Math.round(view.progress * 100);
  return (
    <div className="rsx" style={style} data-run-sheet={view.now ? 'on' : 'before'}>
      <style>{CSS}</style>
      <div className="rsx-now">
        {view.now ? (
          <span className="rsx-air"><i />ON AIR</span>
        ) : (
          <span className="rsx-air wait">STARTS AT {view.rows[0].at}</span>
        )}
        <span>
          <span className="rsx-title" data-on-air={view.now?.name ?? ''}>{view.now?.name ?? view.next?.name}</span>
          {subOf(view.now ?? view.next) && <span className="rsx-about">{subOf(view.now ?? view.next)}</span>}
        </span>
        {view.now && view.left !== null && view.of !== null ? (
          <div className={`rsx-ring${over ? ' over' : ''}`} style={{ background: `conic-gradient(${over ? '#ffb340' : '#ff453a'} 0 ${ringFill}%, rgba(255,255,255,.1) 0)` }}>
            <span>
              <span>
                <b data-time-left="">{over ? `+${mmss(-view.left)}` : mmss(view.left)}</b>
                <small>{over ? `over its ${mmss(view.of)}` : `left of ${mmss(view.of)}`}</small>
              </span>
            </span>
          </div>
        ) : (
          <span />
        )}
        <div className="rsx-foot">
          <span>Service clock<b>{new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b></span>
          <span>Ends at<b>{view.ends}</b></span>
          {view.drift !== null && (
            <span className={view.drift > 0 ? 'behind' : 'ahead'} data-drift={view.drift}>
              {view.drift === 0 ? '● On time' : view.drift > 0 ? `● ${view.drift} min behind` : `● ${-view.drift} min ahead`}
            </span>
          )}
        </div>
      </div>
      <div className="rsx-list">
        <h4>{sheet.service} · {sheet.startTime}</h4>
        {from > 0 && <div className="rsx-more">{from} done before</div>}
        {shown.map((r) => (
          <div key={r.id} className={`rsx-item ${r.state}`} data-part={r.name} data-state={r.state}>
            <span className="t">{r.at}</span>
            <span className="n">
              {r.name}
              {subOf(r) && <span className="w">{subOf(r)}</span>}
            </span>
            <span className="s">{r.state === 'done' ? '✓ done' : r.state === 'on' ? 'ON AIR' : r.state === 'next' ? 'NEXT' : ''}</span>
          </div>
        ))}
        {later > 0 && <div className="rsx-more">and {later} more</div>}
        {serving.length > 0 && (
          <div className="rsx-serving" data-run-sheet-serving>
            {serving.map((s) => (
              <span key={s.team}><b>{s.team}</b> · {s.people}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const PHONE_CSS = `
.rsp { min-height: 100vh; background: #0b0a0d; color: #f4f1f6; font-family: Figtree, -apple-system, "Segoe UI", system-ui, sans-serif; padding: 18px 16px 28px; display: grid; gap: 12px; align-content: start; }
.rsp h1 { margin: 0; font-size: 15px; color: #b2abb7; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.rsp-card { border-radius: 16px; padding: 14px 16px; display: grid; gap: 4px; background: #1a181d; }
.rsp-card .k { font-size: 13px; font-weight: 800; letter-spacing: .08em; }
.rsp-card .t { font-size: 22px; font-weight: 800; line-height: 1.2; }
.rsp-card .d { font-size: 15px; color: #c9c2cf; }
.rsp-card.on { background: rgba(255,69,58,.16); box-shadow: inset 4px 0 0 #ff453a; } .rsp-card.on .k { color: #ff6b62; }
.rsp-card.next { background: rgba(48,209,88,.12); box-shadow: inset 4px 0 0 #30d158; } .rsp-card.next .k { color: #30d158; }
.rsp-row { display: grid; grid-template-columns: 52px minmax(0,1fr) auto; gap: 10px; padding: 10px 4px; border-top: 1px solid rgba(255,255,255,.08); font-size: 16px; align-items: baseline; }
.rsp-row .t { color: #b2abb7; font-variant-numeric: tabular-nums; } .rsp-row .s { font-size: 13px; color: #b2abb7; }
.rsp-row.done { color: #b2abb7; }
.rsp-row.on { color: #fff; font-weight: 700; } .rsp-row.on .s { color: #ff6b62; font-weight: 800; }
.rsp-foot { font-size: 15px; color: #c9c2cf; }
`;

/** The same run sheet on a phone (approved mock-up, screen 2): the part on air, what's next, then the order. */
export function RunSheetPhone({ sheet, now }: { sheet: RunSheet | null; now: number }) {
  if (!sheet || !sheet.parts.length) {
    return (
      <div className="rsp" data-run-sheet="empty">
        <style>{PHONE_CSS}</style>
        <h1>Run sheet</h1>
        <div className="rsp-card"><span className="t">Nothing yet</span><span className="d">The order of service appears here when the booth opens today’s service.</span></div>
      </div>
    );
  }
  const view = runSheetView(sheet, now);
  return (
    <div className="rsp" data-run-sheet={view.now ? 'on' : 'before'}>
      <style>{PHONE_CSS}</style>
      <h1>{sheet.service} · {sheet.startTime}</h1>
      {view.now && (
        <div className="rsp-card on">
          <span className="k">ON AIR{view.left !== null ? (view.left >= 0 ? ` · ${mmss(view.left)} left` : ` · ${mmss(-view.left)} over`) : ''}</span>
          <span className="t">{view.now.name}</span>
          {subOf(view.now) && <span className="d">{subOf(view.now)}</span>}
        </div>
      )}
      {view.next && (
        <div className="rsp-card next">
          <span className="k">{view.now ? 'NEXT' : `STARTS AT ${view.rows[0].at}`}</span>
          <span className="t">{view.next.name}</span>
          {subOf(view.next) && <span className="d">{subOf(view.next)}</span>}
        </div>
      )}
      <div>
        {view.rows.map((r) => (
          <div key={r.id} className={`rsp-row ${r.state}`} data-state={r.state}>
            <span className="t">{r.at}</span>
            <span>{r.name}</span>
            <span className="s">{r.state === 'done' ? '✓ done' : r.state === 'on' ? 'ON AIR' : ''}</span>
          </div>
        ))}
      </div>
      {(sheet.serving ?? []).length > 0 && (
        <div className="rsp-card" data-run-sheet-serving>
          <span className="k">SERVING TODAY</span>
          {sheet.serving!.map((s) => (
            <span key={s.team} className="d"><b>{s.team}</b> · {s.people}</span>
          ))}
        </div>
      )}
      <span className="rsp-foot">
        Ends at {view.ends}
        {view.drift !== null && view.drift !== 0 && ` · ${Math.abs(view.drift)} min ${view.drift > 0 ? 'behind' : 'ahead'}`}
      </span>
    </div>
  );
}
