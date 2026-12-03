import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Check, Loader2, MessageCircleQuestion, Quote, Sparkles, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/shell/AppShell';
import { AI_SETTINGS_CHANGED_EVENT, loadAiSettings } from '@/ai/settings';
import { aiReady, DAY_NAMES, whereItGoes, writeForSermon, type DevotionalDay, type SermonSource, type Writing } from '@/ai/sermonWriter';

const field = 'w-full rounded-[10px] bg-background px-3 py-2 text-[15px] leading-relaxed shadow-[inset_0_0_0_1px_hsl(var(--border))]';

/** A switch-like button: "Check it" until the pastor has, then "✓ Checked" in green with words */
function CheckedButton({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      aria-pressed={on}
      aria-label={label}
      className={`min-h-[36px] px-3 rounded-[10px] text-sm font-semibold flex items-center gap-1.5 ${on ? 'bg-[hsl(var(--success)/0.16)] text-[hsl(142_70%_62%)]' : 'bg-muted text-foreground hover:bg-muted/70'}`}
      data-checked={on ? 'yes' : 'no'}
    >
      {on ? (
        <>
          <Check className="w-4 h-4" aria-hidden="true" /> Checked
        </>
      ) : (
        'Mark as checked'
      )}
    </button>
  );
}

/**
 * Write with AI (After the service, 1.19.36): drafts of the episode's summary, key quotes,
 * small-group questions and the week's devotional, written from this sermon by the AI the church
 * set up, each to be read and marked as checked before it is used or saved.
 */
export function WriteWithAi({
  source,
  writing,
  onWriting,
  onUseSummary,
  onSave,
}: {
  source: SermonSource;
  writing?: Writing;
  onWriting: (w: Writing) => void;
  onUseSummary: (summary: string) => void;
  onSave: (what: 'quotes' | 'questions' | 'devotional') => void;
}) {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(loadAiSettings);
  const [ready, setReady] = useState<boolean | null>(null);
  const [step, setStep] = useState<'episode' | 'devotional' | null>(null);
  const [problem, setProblem] = useState('');
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const reload = () => setSettings(loadAiSettings());
    window.addEventListener(AI_SETTINGS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(AI_SETTINGS_CHANGED_EVENT, reload);
  }, []);
  useEffect(() => {
    let live = true;
    void aiReady(settings).then((r) => live && setReady(r));
    return () => {
      live = false;
    };
  }, [settings]);
  useEffect(() => () => request.current?.abort(), []);

  const write = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setProblem('');
    try {
      const w = await writeForSermon(settings, source, setStep, controller.signal);
      onWriting(w);
      toast.success('Written. Read each one and mark it as checked before using it.');
    } catch (e) {
      if (!controller.signal.aborted) setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      if (request.current === controller) setStep(null);
    }
  };
  const cancel = () => {
    request.current?.abort();
    setStep(null);
  };

  const enoughWords = source.words.join(' ').split(/\s+/).length >= 25;
  const set = (change: Partial<Writing>) => writing && onWriting({ ...writing, ...change });
  const checked = (k: 'summary' | 'quotes' | 'questions', on: boolean) => writing && onWriting({ ...writing, checked: { ...writing.checked, [k]: on } });
  const setDay = (i: number, change: Partial<DevotionalDay>) => writing && set({ days: writing.days.map((d, j) => (j === i ? { ...d, ...change } : d)) });
  const daysChecked = writing?.days.filter((d) => d.checked).length ?? 0;

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
          Written with AI from this sermon
        </span>
      }
      description={
        writing
          ? `Drafts by ${writing.by}, from what the preacher said and the scriptures shown. Read each one, change what you like, and mark it as checked before it is used.`
          : 'The episode’s summary, key quotes, questions for small groups and a devotional for each day of the week, written from what the preacher said and the scriptures shown. You check every word before any of it is used.'
      }
      actions={
        step ? (
          <Button variant="secondary" onClick={cancel}>
            Stop
          </Button>
        ) : ready ? (
          <Button onClick={() => void write()} disabled={!enoughWords} variant={writing ? 'secondary' : 'default'} data-write-ai>
            <Sparkles className="w-4 h-4" /> {writing ? 'Write them again' : 'Write with AI'}
          </Button>
        ) : ready === false ? (
          <Button variant="secondary" onClick={() => navigate('/settings?pane=listening')} data-ai-setup>
            Set up an AI in Settings
          </Button>
        ) : null
      }
    >
      <div className="grid gap-4" data-ai-section>
        {ready === false && <p className="m-0 text-sm text-muted-foreground">Choose Claude, OpenAI or a model on this computer (Ollama) in Settings → Listening → AI. A model on this computer keeps the sermon in the building.</p>}
        {ready && !writing && !step && <p className="m-0 text-sm text-muted-foreground" data-ai-where>{enoughWords ? whereItGoes(settings) : 'Too few words were heard between the handles to write from. Move the handles to take in the whole sermon.'}</p>}
        {writing && ready && !step && <p className="m-0 text-[13px] text-muted-foreground">{whereItGoes(settings)} Writing them again replaces these drafts.</p>}
        {step && (
          <p className="m-0 flex items-center gap-2 text-[15px]" role="status" data-ai-busy>
            <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
            {step === 'episode' ? 'Writing the summary, quotes and questions…' : 'Writing the week’s devotional…'} This can take a minute.
          </p>
        )}
        {problem && (
          <div className="rounded-xl px-4 py-3 bg-[hsl(var(--warning)/0.14)] flex flex-wrap items-center gap-3" role="alert" data-ai-problem>
            <span className="min-w-0 flex-1 text-sm">
              <b className="block">The AI couldn’t write these</b>
              {problem}
            </span>
            <Button variant="secondary" onClick={() => void write()}>
              Try again
            </Button>
          </div>
        )}

        {writing && (
          <div className="grid gap-4 xl:grid-cols-2 items-start">
            <div className="rounded-xl bg-muted/40 p-4 grid gap-3" data-ai-summary>
              <b className="text-[15px]">The episode’s summary</b>
              <textarea value={writing.summary} onChange={(e) => set({ summary: e.target.value })} rows={4} className={field} aria-label="The episode’s summary" />
              <div className="flex flex-wrap gap-2">
                <CheckedButton on={!!writing.checked?.summary} onChange={(on) => checked('summary', on)} label="The summary is checked" />
                <Button variant="secondary" onClick={() => onUseSummary(writing.summary)} disabled={!writing.checked?.summary} data-use-summary>
                  Use it as the episode’s description
                </Button>
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 p-4 grid gap-3" data-ai-quotes>
              <b className="text-[15px] flex items-center gap-2">
                <Quote className="w-4 h-4 text-primary" aria-hidden="true" /> Key quotes
              </b>
              {writing.quotes.length ? (
                <>
                  <ul className="m-0 p-0 list-none grid gap-2">
                    {writing.quotes.map((q) => (
                      <li key={q} className="text-[15px] leading-snug">“{q}”</li>
                    ))}
                  </ul>
                  <p className="m-0 text-[13px] text-muted-foreground">Each is the preacher’s own words, found in what was heard.</p>
                </>
              ) : (
                <p className="m-0 text-sm text-muted-foreground">None of the quotes the AI chose were the preacher’s exact words, so none are shown.</p>
              )}
              <div className="flex flex-wrap gap-2">
                <CheckedButton on={!!writing.checked?.quotes} onChange={(on) => checked('quotes', on)} label="The quotes are checked" />
                <Button variant="secondary" onClick={() => onSave('quotes')} disabled={!writing.checked?.quotes || !writing.quotes.length}>
                  Save the quotes
                </Button>
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 p-4 grid gap-3" data-ai-questions>
              <b className="text-[15px] flex items-center gap-2">
                <MessageCircleQuestion className="w-4 h-4 text-primary" aria-hidden="true" /> For small groups
              </b>
              <textarea
                value={writing.questions.join('\n')}
                onChange={(e) => set({ questions: e.target.value.split('\n') })}
                rows={Math.max(5, writing.questions.length + 1)}
                className={field}
                aria-label="Questions for small groups, one a line"
              />
              <div className="flex flex-wrap gap-2">
                <CheckedButton on={!!writing.checked?.questions} onChange={(on) => checked('questions', on)} label="The questions are checked" />
                <Button variant="secondary" onClick={() => onSave('questions')} disabled={!writing.checked?.questions} data-save-questions>
                  Save the questions
                </Button>
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 p-4 grid gap-3 xl:col-span-2" data-ai-devotional>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <b className="text-[15px] flex items-center gap-2">
                  <Sun className="w-4 h-4 text-primary" aria-hidden="true" /> This week’s devotional
                </b>
                <span className="flex flex-wrap items-center gap-3">
                  <span className="text-sm text-muted-foreground" data-days-checked>
                    {daysChecked} of {writing.days.length} days checked
                  </span>
                  <Button variant="secondary" onClick={() => onSave('devotional')} disabled={daysChecked < writing.days.length} data-save-devotional>
                    Save the devotional
                  </Button>
                </span>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {writing.days.map((d, i) => (
                  <div key={d.day} className="rounded-xl bg-card p-4 grid gap-2 shadow-[0_0_0_1px_hsl(var(--border))]" data-day={d.day}>
                    <span className="text-[13px] font-semibold text-muted-foreground">
                      {DAY_NAMES[d.day - 1] ?? `Day ${d.day}`} · day {d.day} of {writing.days.length}
                    </span>
                    <input value={d.title} onChange={(e) => setDay(i, { title: e.target.value })} className={`${field} font-semibold`} aria-label={`${DAY_NAMES[d.day - 1]}: title`} />
                    {d.reference && (
                      <p className="m-0 text-[15px] leading-relaxed">
                        <span className="font-serif">{d.verse}</span> <b className="whitespace-nowrap">{d.reference}</b>
                      </p>
                    )}
                    <textarea value={d.thought} onChange={(e) => setDay(i, { thought: e.target.value })} rows={5} className={field} aria-label={`${DAY_NAMES[d.day - 1]}: the thought`} />
                    <label className="grid gap-1">
                      <span className="text-[13px] font-semibold text-muted-foreground">Today</span>
                      <input value={d.today} onChange={(e) => setDay(i, { today: e.target.value })} className={field} />
                    </label>
                    <div>
                      <CheckedButton on={!!d.checked} onChange={(on) => setDay(i, { checked: on })} label={`${DAY_NAMES[d.day - 1]} is checked`} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
