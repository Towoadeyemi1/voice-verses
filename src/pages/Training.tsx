import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Hand, PlayCircle, Wand2 } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import '@/components/settings/settings.css';
import { loadProgress, startLesson, TRAINING_CHANGED, TrainingProgress } from '@/lib/guide';
import { COMING, groupsFor, LessonCard, LESSONS, lessonById } from '@/lib/lessons';
import { loadRole } from '@/lib/role';
import { showBoothSetup } from '@/lib/boothSetup';

/**
 * Training (1.19.1, approved mock-up docs/design/training/Main.dc.html): every
 * lesson by who needs it. Show me: Voice Verses does each step on the real
 * screens, with a pointer and a voice. Let me try: you do it, it waits and
 * checks. Everything runs in practice: nothing reaches the room.
 */
const Training = () => {
  const navigate = useNavigate();
  const [progress, setProgress] = useState<TrainingProgress>(loadProgress);
  useEffect(() => {
    const sync = () => setProgress(loadProgress());
    window.addEventListener(TRAINING_CHANGED, sync);
    return () => window.removeEventListener(TRAINING_CHANGED, sync);
  }, []);

  const open = (card: LessonCard, mode: 'show' | 'try' = 'show') => {
    if (card.kind === 'booth-setup') {
      showBoothSetup();
      navigate('/');
      return;
    }
    // Lessons happen on the live screen; the guide takes it from there
    navigate('/');
    startLesson(card.lesson.id, mode);
  };

  const last = progress.last && lessonById(progress.last.id) && !progress.done[progress.last.id] && groupsFor(loadRole()).some((g) => g.id === lessonById(progress.last!.id)!.group) ? progress.last : null;
  const lastCard = last ? lessonById(last.id)! : null;
  const role = loadRole();
  const groups = groupsFor(role);
  const mine = LESSONS.filter((c) => groups.some((g) => g.id === c.group));
  const total = mine.length;
  const finished = mine.filter((c) => progress.done[c.lesson.id]).length;

  return (
    <AppShell
      title="Training"
      subtitle="Short lessons on the real screens. Watch it done, with a voice and a pointer, or do it yourself."
      actions={<span className="text-sm text-muted-foreground">{finished} of {total} done on this computer</span>}
      wide
    >
      <div className="vvs tr-page" data-training>
        <div className="tr-main">
          {last && lastCard && (
            <div className="tr-carry" data-training-carry>
              <span className="ring" role="img" aria-label={`${last.step} of ${last.of} steps done`} style={{ background: `conic-gradient(var(--s-accent) 0 ${Math.round((last.step / last.of) * 100)}%, var(--s-fill-2) 0 100%)` }}>
                <b>
                  {last.step}/{last.of}
                </b>
              </span>
              <span className="text">
                <b>Carry on: {lastCard.lesson.title}</b>
                <span>{lastCard.lesson.steps[last.step]?.say ?? ''}</span>
              </span>
              <button type="button" className="st-btn primary" onClick={() => (navigate('/'), startLesson(last.id, last.mode, last.step))}>
                Carry on
              </button>
            </div>
          )}

          {groups.map((g) => {
            const cards = LESSONS.filter((c) => c.group === g.id);
            const coming = COMING.filter((c) => c.group === g.id);
            return (
              <section key={g.id} className="tr-group">
                <header>
                  <h2>{g.title}</h2>
                  <span>{g.who}</span>
                </header>
                <div className="tr-grid">
                  {cards.map((card) => {
                    const done = !!progress.done[card.lesson.id];
                    const steps = card.lesson.steps.length;
                    return (
                      <div key={card.lesson.id} className="tr-card" data-lesson={card.lesson.id}>
                        <div className="top">
                          <b>{card.lesson.title}</b>
                          <span className={`st-pill ${done ? '' : 'accent'}`}>{done ? '✓ Done' : 'New'}</span>
                        </div>
                        <p>{card.lesson.desc}</p>
                        <span className="meta">
                          {steps ? `${steps} steps · ` : ''}
                          {card.lesson.minutes} min
                        </span>
                        <div className="acts">
                          {card.kind === 'demo' ? (
                            <button type="button" className="st-btn soft" onClick={() => open(card)} data-lesson-show>
                              <PlayCircle />
                              Watch
                            </button>
                          ) : card.kind === 'booth-setup' ? (
                            <button type="button" className="st-btn soft" onClick={() => open(card)} data-lesson-show>
                              <Wand2 />
                              Open
                            </button>
                          ) : (
                            <>
                              <button type="button" className="st-btn soft" onClick={() => open(card, 'show')} data-lesson-show>
                                <Eye />
                                Show me
                              </button>
                              <button type="button" className="st-btn" onClick={() => open(card, 'try')} data-lesson-try>
                                <Hand />
                                Let me try
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {coming.map((c) => (
                    <div key={c.title} className="tr-card soon">
                      <div className="top">
                        <b>{c.title}</b>
                        <span className="st-pill">Coming soon</span>
                      </div>
                      <p>{c.desc}</p>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <aside className="tr-side">
          <div className="tr-box">
            <b>Practice</b>
            {role === 'pulpit' ? (
              <p>Every lesson runs in practice. Show works as usual, but nothing reaches the booth or the screens, so you can practise at home with no booth at all.</p>
            ) : (
              <p>Every lesson runs in practice. Live, Next and Take work as usual, but nothing reaches the projector, stream, stage or ProPresenter.</p>
            )}
            <span className="tr-band">{role === 'pulpit' ? 'Practice: nothing goes to the booth' : 'Practice: nothing goes to the room'}</span>
            <span className="small">
              Each lesson asks first whether to play the guide’s voice: choose Words only if this computer’s sound goes to the room. During a service the guide is never heard. The voice is recorded in Voice Verses, so it works offline.
            </span>
            <span className="small" data-voice-credit>
              The guide’s voice was made with Kyutai’s Pocket TTS (CC BY 4.0), from a voice Kyutai shares freely (CC0).
            </span>
          </div>
{role === 'booth' && (
            <>
          <div className="tr-box">
            <b>Stuck during a service?</b>
            <p>
              Every warning has <b>Show me the fix</b>: the right page opens with the one thing to change lit up. <b>When something goes wrong</b> shows where.
            </p>
          </div>
          <div className="tr-box">
            <b>New computer?</b>
            <p>Set up your booth opens by itself the first time Voice Verses starts. Run it again any time.</p>
            <button type="button" className="st-btn" onClick={() => open(LESSONS.find((c) => c.kind === 'booth-setup')!)}>
              <Wand2 />
              Set up your booth
            </button>
          </div>
            </>
          )}
        </aside>
      </div>
    </AppShell>
  );
};

export default Training;
