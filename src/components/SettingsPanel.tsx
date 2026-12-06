import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AudioLines, BookOpen, Globe, Podcast, Users, CalendarDays, Download, FolderSync, Image as ImageIcon, Laptop, Mic, MonitorUp, Music2, Network, Radio, SlidersHorizontal, Sparkles, Workflow, X, type LucideIcon } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BibleVersionSettings } from './BibleVersionSettings';
import { StorageSettings } from './StorageSettings';
import { ServiceLogoSettings } from './ServiceLogoSettings';
import { BibleParser } from '@/lib/bibleParser';
import { BibleVersionType } from '@/types/bibleVersion';
import { SpeechEngineSettings } from './SpeechEngineSettings';
import { DesktopDownloads } from './DesktopDownloads';
import { AiAssistantSettings } from './AiAssistantSettings';
import { ProPresenterSettings } from './ProPresenterSettings';
import { MicrophoneSettings } from './MicrophoneSettings';
import { ScreenSettings } from './ScreenSettings';
import { FeatureSettings } from './FeatureSettings';
import { BoothCheckPage } from './settings/BoothCheckPage';
import { SpiritPage, useSpirit } from './settings/SpiritPage';
import { CuesPage } from './settings/CuesPage';
import { MovesPage } from './settings/MovesPage';
import { DevicesPage } from './settings/DevicesPage';
import { PlanningCenterPage } from './settings/PlanningCenterPage';
import { PodcastPage } from './settings/PodcastPage';
import { OnlinePage } from './settings/OnlinePage';
import { RolePage } from './settings/RolePage';
import { PeoplePage } from './settings/PeoplePage';
import { PartGate } from './people/PartGate';
import type { PartId } from '@/lib/people';
import { ListenFromSection } from './settings/ListenFromSection';
import { loadRole } from '@/lib/role';
import { showMeTheFix } from '@/lib/fixGuide';
import { UpdatesSection } from './settings/UpdatesSection';
import { useUpdates } from '@/hooks/use-updates';
import { MOVES, moveCanBeHandsFree, moveTrust, noticed } from '@/lib/spirit';
import { List, Ring, Row, Section, Sq, Tint } from './settings/kit';
import { BoothCheckItem, needsAttention, runBoothCheck } from '@/lib/boothCheck';
import { desktop } from '@/lib/desktop';
import type { BoothFix } from './live/BoothCheck';
import type { Service } from '@/types/service';

export type Pane = 'booth' | 'spirit' | 'moves' | 'cues' | 'features' | 'bible' | 'listening' | 'screens' | 'network' | 'songs' | 'logo' | 'library' | 'propresenter' | 'devices' | 'planningcenter' | 'online' | 'podcast' | 'people' | 'role' | 'app';

const GROUPS: { label: string; panes: { id: Pane; label: string; hint: string; icon: LucideIcon; tint: Tint }[] }[] = [
  {
    label: 'spirit',
    panes: [
      { id: 'spirit', label: 'How spirit runs', hint: 'Gets each part of the service ready, and learns how your church runs.', icon: Sparkles, tint: 'spirit' },
      { id: 'moves', label: 'What spirit does', hint: 'Every move spirit can make in a service, and how far each is trusted.', icon: Workflow, tint: 'violet' },
      { id: 'cues', label: 'Cues', hint: 'What the preacher says that gets the next part ready.', icon: AudioLines, tint: 'teal' },
    ],
  },
  {
    label: 'This service',
    panes: [
      { id: 'features', label: 'Features', hint: 'Choose what Voice Verses does by itself.', icon: SlidersHorizontal, tint: 'gold' },
      { id: 'bible', label: 'Bible', hint: 'The translation on the screens, and more you can add.', icon: BookOpen, tint: 'blue' },
      { id: 'songs', label: 'Songs and CCLI', hint: 'Your CCLI licence on song slides.', icon: Music2, tint: 'violet' },
      { id: 'logo', label: 'Logo', hint: 'The church logo for the screens.', icon: ImageIcon, tint: 'pink' },
    ],
  },
  {
    label: 'In the booth',
    panes: [
      { id: 'listening', label: 'Listening', hint: 'The microphone, the language, and how speech is heard.', icon: Mic, tint: 'rose' },
      { id: 'screens', label: 'Screens and outputs', hint: 'What each screen in the room shows, and how it gets there.', icon: MonitorUp, tint: 'indigo' },
      { id: 'propresenter', label: 'ProPresenter', hint: 'Optional. Also send the verses into ProPresenter, on this computer or another.', icon: Radio, tint: 'orange' },
    ],
  },
  {
    label: 'After the service',
    panes: [{ id: 'podcast', label: 'Podcast', hint: 'Where each sermon goes, and the welcome and closing around it.', icon: Podcast, tint: 'violet' }],
  },
  {
    label: 'Other apps',
    panes: [
      { id: 'online', label: 'Voice Verses Online', hint: 'Volunteers see when they serve, answer and add away days on their phones.', icon: Globe, tint: 'blue' },
      { id: 'planningcenter', label: 'Planning Center', hint: 'Your plans come in by themselves: the order, songs with their words, readings, notes and pictures.', icon: CalendarDays, tint: 'teal' },
      { id: 'devices', label: 'Other apps and devices', hint: 'Let a Stream Deck, a phone or your church’s apps use Voice Verses over the network.', icon: Network, tint: 'indigo' },
    ],
  },
  {
    label: 'This computer',
    panes: [
      { id: 'people', label: 'People and roles', hint: 'Who can use this booth, and what each person can change. Only a super admin changes this page.', icon: Users, tint: 'indigo' },
      { id: 'role', label: 'What this computer is for', hint: 'The booth, or preparing and preaching sermons.', icon: Laptop, tint: 'gold' },
      { id: 'library', label: 'Library and backup', hint: 'Keep services and media in a shared folder, and back them up.', icon: FolderSync, tint: 'slate' },
      { id: 'app', label: 'Desktop app', hint: 'Voice Verses for Mac and Windows.', icon: Download, tint: 'teal' },
    ],
  },
];
const PANES = GROUPS.flatMap((g) => g.panes);
/** Which part of People and roles each page belongs to (1.19.38); the Booth check is never locked */
const PANE_PART: Partial<Record<Pane, PartId | 'people'>> = {
  spirit: 'listening', moves: 'listening', cues: 'listening', features: 'listening', bible: 'listening', listening: 'listening',
  songs: 'songs', logo: 'media', screens: 'screens', network: 'screens',
  propresenter: 'connections', devices: 'connections', planningcenter: 'connections', online: 'people',
  podcast: 'after', people: 'people', role: 'computer', library: 'computer', app: 'computer',
};
/** A computer for preparing and preaching (1.19.30) has only what it uses */
const PULPIT_PANES: Pane[] = ['role', 'bible', 'app'];

const LANGUAGES: [string, string][] = [
  ['en', 'English'], ['es', 'Spanish (Español)'], ['fr', 'French (Français)'], ['de', 'German (Deutsch)'], ['it', 'Italian (Italiano)'],
  ['pt', 'Portuguese (Português)'], ['nl', 'Dutch (Nederlands)'], ['pl', 'Polish (Polski)'], ['ru', 'Russian (Русский)'],
  ['zh', 'Chinese (中文)'], ['ja', 'Japanese (日本語)'], ['ko', 'Korean (한국어)'],
];

const readSettings = () => {
  try {
    return JSON.parse(localStorage.getItem('cornerstone-settings') || '{}');
  } catch {
    return {};
  }
};
/** Changes save as they are made: no Save button to forget. */
const saveSetting = (change: Record<string, unknown>) => {
  const settings = { ...readSettings(), ...change };
  localStorage.setItem('cornerstone-settings', JSON.stringify(settings));
  window.dispatchEvent(new CustomEvent('settings-updated', { detail: settings }));
};

/** Which sidebar item a booth check problem belongs to */
const paneOf = (id: string): Pane | null =>
  id.startsWith('mic') || id === 'speech' || id === 'device-sound' ? 'listening' : id.startsWith('screen') || id.startsWith('sdi-') || id.startsWith('ndi-') ? 'screens' : id === 'propresenter' ? 'propresenter' : id === 'bible' ? 'bible' : null;

/**
 * Settings (docs/design/settings-redesign.html): the booth check at the top, the
 * subjects grouped down the side with coloured icons, one page at a time.
 * Everything saves as it is changed.
 */
export const SettingsPanel = ({
  onClose,
  initial = 'features',
  framed = true,
  service,
  serviceIsToday,
}: {
  onClose?: () => void;
  initial?: Pane;
  framed?: boolean;
  service?: Service | null;
  serviceIsToday?: boolean;
}) => {
  const spirit = useSpirit();
  const newNoticed = noticed(spirit).length;
  const earnedMoves = MOVES.filter((m) => m.works && moveTrust(spirit, m.id).level !== 'handsfree' && moveCanBeHandsFree(spirit, m.id)).length;
  const navigate = useNavigate();
  const pulpit = loadRole() === 'pulpit';
  const [pane, setPane] = useState<Pane>(pulpit ? (PULPIT_PANES.includes(initial) ? initial : 'role') : initial === 'network' ? 'screens' : initial);
  const groups = pulpit ? GROUPS.map((g) => ({ ...g, panes: g.panes.filter((p) => PULPIT_PANES.includes(p.id)) })).filter((g) => g.panes.length) : GROUPS;
  const update = useUpdates();
  const [bibleVersion, setBibleVersion] = useState<BibleVersionType>('kjv');
  const [ccliLicense, setCcliLicense] = useState<string>(() => readSettings().ccliLicense || '');
  const [language, setLanguage] = useState<string>(() => localStorage.getItem('transcription_language') || 'en');
  const [booth, setBooth] = useState<BoothCheckItem[] | null>(null);

  useEffect(() => {
    BibleParser.initializeVersion();
    setBibleVersion(BibleParser.getVersion());
  }, []);
  useEffect(() => {
    let stopped = false;
    if (pulpit) return;
    const check = () => runBoothCheck({ service, serviceIsToday }).then((items) => !stopped && setBooth(items)).catch(() => {});
    void check();
    const timer = window.setInterval(check, 30_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [service, serviceIsToday, pane, pulpit]);

  // Show me the fix (1.19.11) from the Booth check page: the page, the control lit up, then back to the Booth check
  const mounted = useRef(true);
  useEffect(
    () => () => {
      // Its fix ends at the next look (a fix started on the live screen goes on)
      mounted.current = false;
    },
    [],
  );
  const fix = (f: BoothFix, item?: { id: string }) => {
    if (f.action === 'microphone') void desktop?.microphone?.openSettings();
    else if (f.action === 'plan') {
      onClose?.();
      navigate('/service-planner');
    } else if (f.pane) {
      void showMeTheFix(f, {
        open: (p) => setPane(p === 'network' ? 'screens' : p),
        isOpen: () => mounted.current,
        close: () => setPane('booth'),
        check: async () => {
          if (!item) return false;
          const found = (await runBoothCheck({ service, serviceIsToday })).find((c) => c.id === item.id);
          return !found || found.state === 'ok';
        },
      });
    }
  };

  const todo = booth ? needsAttention(booth) : [];
  const badge = (id: Pane) => todo.filter((c) => paneOf(c.id) === id).length;
  const current = pane === 'booth' ? { label: 'Booth check', hint: 'Everything the service needs, checked every minute.' } : PANES.find((p) => p.id === pane)!;

  return (
    <div
      className={`vvs st-window ${framed ? 'h-full' : 'min-h-[720px] rounded-[18px] shadow-[0_0_0_1px_rgba(255,245,255,.07)]'}`}
      data-settings
    >
      <nav className="st-side" aria-label="Settings">
        {framed && <h1>Settings</h1>}
{!pulpit && (
        <button type="button" className="st-ready" aria-current={pane === 'booth' ? 'page' : undefined} onClick={() => setPane('booth')} data-settings-booth>
          <Ring done={booth ? booth.length - todo.length : 0} total={booth?.length || 1}>
            <b style={{ color: todo.length ? 'var(--s-warn)' : 'var(--s-ink)' }}>{booth ? todo.length || '✓' : '…'}</b>
          </Ring>
          <span>
            <strong>{!booth ? 'Checking the booth…' : todo.length ? `${todo.length} ${todo.length === 1 ? 'thing' : 'things'} to check` : 'Ready for the service'}</strong>
            <span className="sub">Booth check</span>
          </span>
        </button>
        )}
        <div className="st-groups">
          {groups.map((g) => (
            <div key={g.label} className="st-group">
              <p className={`st-group-label ${g.label === 'spirit' ? 'as-named' : ''}`}>{g.label}</p>
              {g.panes.map((p) => (
                <button key={p.id} type="button" className="st-nav" aria-current={pane === p.id ? 'page' : undefined} onClick={() => setPane(p.id)} data-pane={p.id}>
                  <Sq tint={p.tint} icon={p.icon} />
                  <span className="name">{p.label}</span>
                  {badge(p.id) > 0 && <span className="st-badge" aria-label={`${badge(p.id)} to check`}>{badge(p.id)}</span>}
                  {p.id === 'moves' && earnedMoves > 0 && <span className="st-badge" style={{ color: 'var(--s-accent)', background: 'var(--s-accent-soft)' }}>{earnedMoves} earned</span>}
                  {p.id === 'app' && update && ['available', 'ready', 'downloaded'].includes(update.status) && (
                    <span className="st-badge" style={{ color: 'var(--s-accent)', background: 'var(--s-accent-soft)' }} data-update-badge>
                      {update.version}
                    </span>
                  )}
                  {p.id === 'cues' && newNoticed > 0 && <span className="st-badge" style={{ color: 'var(--s-accent)', background: 'var(--s-accent-soft)' }}>{newNoticed} new</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </nav>

      <main className="st-main" key={pane}>
        <div className="st-top">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{current.label}</h2>
            <p>{current.hint}</p>
          </div>
          {onClose && (
            <button type="button" className="st-iconbtn" onClick={onClose} aria-label="Close settings" title="Close (Esc)">
              <X />
            </button>
          )}
        </div>

        {pane === 'booth' && <BoothCheckPage service={service} serviceIsToday={serviceIsToday} onFix={fix} />}
        <PartGate part={pulpit ? undefined : PANE_PART[pane]} onBack={onClose} inset>
        {pane === 'people' && <PeoplePage />}
        {pane === 'spirit' && <SpiritPage onCues={() => setPane('cues')} />}
        {pane === 'moves' && <MovesPage onCues={() => setPane('cues')} />}
        {pane === 'cues' && <CuesPage service={service} />}
        {pane === 'features' && <FeatureSettings />}
        {pane === 'screens' && <ScreenSettings onGo={setPane} />}
        {pane === 'propresenter' && <ProPresenterSettings />}
        {pane === 'devices' && <DevicesPage />}
        {pane === 'planningcenter' && <PlanningCenterPage />}
        {pane === 'podcast' && <PodcastPage />}
        {pane === 'online' && <OnlinePage />}
        {pane === 'role' && <RolePage />}

        {pane === 'bible' && (
          <div className="st-page">
            <BibleVersionSettings currentVersion={bibleVersion} onVersionChange={setBibleVersion} />
            <p className="st-hint">
              Predictive Next uses cross-references from{' '}
              <a href="https://www.openbible.info/labs/cross-references/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                OpenBible.info
              </a>{' '}
              (CC BY), kept on this computer so they work offline.
            </p>
          </div>
        )}

        {pane === 'listening' && (
          <div className="st-page">
            <ListenFromSection />
            <Section title="Microphone">
              <MicrophoneSettings />
            </Section>
            <Section title="Language">
              <List plain>
                <Row title="The language the preacher speaks" desc="Takes effect the next time listening starts.">
                  <Select
                    value={language}
                    onValueChange={(v) => {
                      setLanguage(v);
                      localStorage.setItem('transcription_language', v);
                    }}
                  >
                    <SelectTrigger id="transcription-language" className="st-select-trigger" aria-label="Language the preacher speaks">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGES.map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Row>
              </List>
            </Section>
            <SpeechEngineSettings />
            <AiAssistantSettings />
          </div>
        )}

        {pane === 'songs' && (
          <div className="st-page">
            <Section title="CCLI">
              <List plain>
                <Row title="CCLI licence number" desc="Shown small on each song’s first slide with its title, writers and copyright, as your licence requires.">
                  <input
                    id="ccli-license"
                    className="st-input w-40"
                    placeholder="e.g. 1234567"
                    aria-label="CCLI licence number"
                    value={ccliLicense}
                    onChange={(e) => {
                      setCcliLicense(e.target.value);
                      saveSetting({ ccliLicense: e.target.value.trim() });
                    }}
                  />
                </Row>
              </List>
            </Section>
          </div>
        )}

        {pane === 'logo' && (
          <div className="st-page">
            <ServiceLogoSettings />
          </div>
        )}
        {pane === 'library' && (
          <div className="st-page">
            <StorageSettings />
          </div>
        )}

        {pane === 'app' && (
          <div className="st-page">
            <UpdatesSection />
            <p className="st-hint">
              The desktop app is the way to run Voice Verses in church: listening runs on the computer with no internet or key needed, keys stay in the system keychain,
              outputs open on their screens by themselves, and the library can be kept in a folder. This website works too, with the browser’s speech recognition.
            </p>
            <DesktopDownloads />
            <p className="st-hint">
              The source code is on{' '}
              <a href="https://github.com/Towoadeyemi1/voice-verses" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                GitHub
              </a>
              . NDI® is a registered trademark of Vizrt NDI AB (
              <a href="https://ndi.video/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                ndi.video
              </a>
              ).
            </p>
          </div>
        )}
        </PartGate>
      </main>
    </div>
  );
};
