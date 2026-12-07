import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route } from "react-router-dom";
import { useEffect } from "react";
import Index from "./pages/Index";
import Projection from "./pages/Projection";
import LowerThird from "./pages/LowerThird";
import Confidence from "./pages/Confidence";
import RunSheet from "./pages/RunSheet";
import DisplayManager from "./pages/DisplayManager";
import Settings from "./pages/Settings";
import Install from "./pages/Install";
import Training from "./pages/Training";
import AfterService from "./pages/AfterService";
import Checklists from "./pages/Checklists";
import { GuideHost } from "./components/guide/GuideHost";
import { PracticeBand } from "./components/guide/PracticeBand";
import ServicePlanner from "./pages/ServicePlanner";
import ServiceBuilder from "./pages/ServiceBuilder";
import Presenter from "./pages/Presenter";
import MediaLibrary from "./pages/MediaLibrary";
import Templates from "./pages/Templates";
import NetworkHome from "./pages/NetworkHome";
import { isNetworkViewer } from "./lib/networkView";
import { seedSamplesOnce } from "./lib/samples/seed";
import { startNetworkPublisher } from "./lib/networkPublisher";
import NotFound from "./pages/NotFound";
import Sermons from "./pages/Sermons";
import SermonEditor from "./pages/SermonEditor";
import Pulpit from "./pages/Pulpit";
import Online from "./pages/Online";
import Members from "./pages/Members";
import { LAST_PAGE_KEY } from "./lib/online/memberWords";
import { startBoothSync } from "./lib/online/boothSync";
import { ConnectBooth } from "./components/pulpit/ConnectBooth";
import { loadRole } from "./lib/role";
import { librarySync } from "./lib/library/librarySync";
import { desktop, type UpdateState } from "./lib/desktop";
import { isDisplayWindow } from "./lib/appUrl";
import { toast } from "sonner";
import { HelpAssistant } from "./components/HelpAssistant";
import { startModules } from "./core/modules";
import { recentEvents } from "./core/bus";
import { listModules } from "./core/registry";
import { BoothPeople } from "./components/people/WhoIsHere";
import { setLogStore, watchSettings } from "./lib/people";
import { indexedDBService } from "./lib/indexedDBService";

const queryClient = new QueryClient();

// Added to the home screen: open straight on the church's page this phone last opened
if (!desktop && typeof window !== 'undefined' && (location.hash === '' || location.hash === '#/') && window.matchMedia?.('(display-mode: standalone)').matches) {
  try {
    const last = localStorage.getItem(LAST_PAGE_KEY);
    if (last && /^[a-z0-9]{6,32}$/.test(last)) location.replace(`#/c/${last}`);
  } catch {
    // a private window
  }
}
// The church's page for members (D60), opened in a browser or from the home screen
const membersPage = !desktop && typeof location !== 'undefined' && location.hash.startsWith('#/c/');

const App = () => {
  useEffect(() => {
    // Display windows (projection etc.) and network viewers only show slides; the operator window does the rest
    if (isDisplayWindow() || isNetworkViewer) return;
    // Voice Verses Online opened in a browser or on a phone (D53): only its own pages, none of the booth
    if (!desktop && location.hash.startsWith('#/online')) return;
    // The church's page for members (D60): only its own page
    if (!desktop && location.hash.startsWith('#/c/')) return;
    // The modules register and start listening on the event bus (D33)
    startModules();
    // People and roles (1.19.38): who changed what is kept with the services, settings changes noted as they are made
    setLogStore(indexedDBService);
    watchSettings();
    // Read-only view of the bus, for the end-to-end checks and for support
    (window as unknown as { __voiceVersesBus?: unknown }).__voiceVersesBus = { recent: recentEvents, modules: listModules };
    librarySync.start();
    // The booth keeps in touch with Voice Verses Online when it is connected (D53); never waited for
    if (desktop) startBoothSync();
    startNetworkPublisher();
    // The first time the app opens: sample services and songs, so it shows what it does (not on a pulpit computer)
    if (loadRole() !== 'pulpit') void seedSamplesOnce();
    // Updates (1.19.9): a message once per version and step; Settings → Desktop app → Updates has the rest
    const updates = desktop?.updates;
    if (!updates) return;
    const told = new Set<string>();
    const tell = (s: UpdateState) => {
      const key = `${s.status}:${s.version}`;
      if (!s.version || told.has(key)) return;
      if (s.status === 'ready') {
        told.add(key);
        toast(`Voice Verses ${s.version} is ready`, {
          description: 'Restart to update now, or it installs the next time you quit. Your services and settings stay.',
          duration: Infinity,
          action: { label: 'Restart to update', onClick: () => void updates.install() },
        });
      } else if (s.status === 'available' && s.how === 'installer') {
        told.add(key);
        toast(`Voice Verses ${s.version} is available`, {
          description: 'Download it now; you install it between services. Settings → Desktop app shows how.',
          duration: Infinity,
          action: { label: 'Download', onClick: () => void updates.download() },
        });
      } else if (s.status === 'downloaded') {
        told.add(key);
        toast(`Voice Verses ${s.version} is downloaded`, {
          description: 'Quit Voice Verses, open the installer and drag the app to Applications (Replace).',
          duration: Infinity,
          action: { label: 'Open the installer', onClick: () => void updates.install() },
        });
      }
    };
    updates.state().then(tell).catch(() => {});
    return updates.onState(tell);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        {/* Hash routing works on GitHub Pages sub-paths and file:// in the desktop app */}
        <HashRouter>
          <Routes>
            <Route path="/" element={isNetworkViewer ? <NetworkHome /> : <Index />} />
            <Route path="/projection" element={<Projection />} />
            <Route path="/lower-third" element={<LowerThird />} />
            <Route path="/confidence" element={<Confidence />} />
            <Route path="/run-sheet" element={<RunSheet />} />
            <Route path="/display-manager" element={<DisplayManager />} />
            <Route path="/service-planner" element={<ServicePlanner />} />
            <Route path="/service-builder/:serviceId" element={<ServiceBuilder />} />
            <Route path="/presenter" element={<Presenter />} />
            <Route path="/media-library" element={<MediaLibrary />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/training" element={<Training />} />
            <Route path="/after-the-service" element={<AfterService />} />
            <Route path="/checklists" element={<Checklists />} />
            <Route path="/install" element={<Install />} />
            <Route path="/sermons" element={<Sermons />} />
            <Route path="/sermons/:id" element={<SermonEditor />} />
            <Route path="/pulpit" element={<Pulpit />} />
            <Route path="/pulpit/:id" element={<Pulpit />} />
            <Route path="/online/*" element={<Online />} />
            <Route path="/c/:code/*" element={<Members />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          {!isNetworkViewer && !membersPage && <HelpAssistant />}
          {!isNetworkViewer && !membersPage && !isDisplayWindow() && <GuideHost />}
          {!isNetworkViewer && !membersPage && !isDisplayWindow() && <PracticeBand />}
          {!isNetworkViewer && !isDisplayWindow() && desktop?.booth && <ConnectBooth />}
          {!isNetworkViewer && !membersPage && !isDisplayWindow() && loadRole() !== 'pulpit' && <BoothPeople />}
        </HashRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
