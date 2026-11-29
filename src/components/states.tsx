import { ReactNode } from 'react';
import { AlertTriangle, LucideIcon } from 'lucide-react';

/**
 * Every state in words (1.19.23, approved mock-up docs/design/cards-and-states.html): what loads
 * shows the shape of what is coming, never "empty" while it loads; empty says what will be here and
 * offers the one thing that fills it; a problem says what went wrong, what to do, and the button that
 * does it, and stays on the page until it is dealt with.
 */

/** Loading: the shape of a list on its way (still under reduced motion), announced as busy */
export function Loading({ rows = 4, label, icon = true }: { rows?: number; label: string; icon?: boolean }) {
  return (
    <div className="grid gap-2.5 py-1" aria-busy="true" aria-label={label} role="status" data-state-loading>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`grid items-center gap-3 ${icon ? 'grid-cols-[36px_minmax(0,1fr)]' : ''}`}>
          {icon && <i className="block h-9 w-9 rounded-[10px] bg-white/[0.09] motion-safe:animate-pulse" />}
          <span className="grid gap-1.5">
            <i className="block h-3.5 rounded-full bg-white/[0.09] motion-safe:animate-pulse" style={{ width: `${[68, 52, 74, 46][i % 4]}%` }} />
            <i className="block h-3 rounded-full bg-white/[0.06] motion-safe:animate-pulse" style={{ width: `${[40, 30, 36, 28][i % 4]}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}

type Action = { label: string; onClick: () => void; primary?: boolean };

const ActionButton = ({ a }: { a: Action }) => (
  <button
    type="button"
    onClick={a.onClick}
    className={`min-h-[36px] px-4 rounded-[10px] text-sm font-semibold ${a.primary ? 'bg-foreground text-background hover:brightness-95' : 'bg-white/[0.09] text-foreground hover:bg-white/[0.13]'}`}
  >
    {a.label}
  </button>
);

/** Empty: what will be here, and the one action that fills it */
export function Empty({ icon: Icon, title, text, actions = [], children }: { icon?: LucideIcon; title: string; text: string; actions?: Action[]; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center text-center gap-2 px-4 py-7" data-state-empty>
      {Icon && (
        <span className="w-11 h-11 rounded-xl bg-white/[0.08] grid place-items-center">
          <Icon className="w-5 h-5" aria-hidden="true" />
        </span>
      )}
      <p className="m-0 mt-1 text-[15px] font-bold">{title}</p>
      <p className="m-0 text-sm text-muted-foreground max-w-[42ch]">{text}</p>
      {actions.length > 0 && <div className="flex flex-wrap justify-center gap-2 mt-1.5">{actions.map((a) => <ActionButton key={a.label} a={a} />)}</div>}
      {children}
    </div>
  );
}

/** A problem, in place of what couldn't load: what went wrong, what to do, and the button that does it */
export function Problem({ title, text, action }: { title: string; text: string; action?: Action }) {
  return (
    <div className="grid justify-items-center text-center gap-2 px-4 py-7" role="alert" data-state-problem>
      <span className="w-11 h-11 rounded-xl bg-[hsl(var(--warning)/0.14)] text-[hsl(38_92%_60%)] grid place-items-center">
        <AlertTriangle className="w-5 h-5" aria-hidden="true" />
      </span>
      <p className="m-0 mt-1 text-[15px] font-bold">{title}</p>
      <p className="m-0 text-sm text-muted-foreground max-w-[44ch]">{text}</p>
      {action && <div className="mt-1.5"><ActionButton a={{ ...action, primary: true }} /></div>}
    </div>
  );
}

/** A problem that stays on the page above what did work, until it is dealt with or closed */
export function ProblemBanner({ title, text, action, onClose }: { title: string; text: string; action?: Action; onClose?: () => void }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto] gap-3 items-center rounded-xl px-4 py-3 bg-[hsl(var(--warning)/0.14)]" role="alert" data-state-banner>
      <AlertTriangle className="w-5 h-5 text-[hsl(38_92%_60%)]" aria-hidden="true" />
      <span className="min-w-0">
        <b className="block text-sm">{title}</b>
        <span className="block text-[13px] text-muted-foreground">{text}</span>
      </span>
      <span className="flex gap-2 col-span-2 sm:col-span-1 justify-end">
        {action && <ActionButton a={action} />}
        {onClose && (
          <button type="button" onClick={onClose} className="min-h-[36px] px-3 rounded-[10px] text-sm font-semibold text-muted-foreground hover:text-foreground">
            Close
          </button>
        )}
      </span>
    </div>
  );
}
