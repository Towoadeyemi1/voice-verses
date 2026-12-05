/**
 * The local API's side in the operator's window (1.19.5, D33). The server is in the desktop
 * app's main process (electron/api.js); this module
 *  - passes every bus event to it (never practice events: the bus holds them back),
 *  - tells it which modules are here,
 *  - answers its commands through src/core/commands.ts,
 *  - answers "services.list" itself, from the saved services,
 *  - turns it on at start when Settings → Other apps and devices was left on.
 */
import { desktop } from '@/lib/desktop';
import { subscribe } from '@/core/bus';
import { answer, ask } from '@/core/commands';
import { listModules } from '@/core/registry';
import { ServiceStorage } from '@/lib/serviceStorage';
import { loadNetworkSettings } from '@/lib/networkPublisher';
import type { Service } from '@/types/service';
import { toast } from 'sonner';
import { CommandError } from '@/core/commands';
import { PackageError, packageFromService, receivePackage } from '@/lib/servicePackage';
import { noteRemote } from '@/lib/remoteControl';
import { itemsOf, parseSermonPackage, putSermon } from '@/lib/sermons/toService';
import { scriptureSlidesFor } from '@/lib/servicePackage';

const SETTINGS_KEY = 'voice-verses-api';

export interface ApiSettings {
  enabled: boolean;
}

export function loadApiSettings(): ApiSettings {
  try {
    return { enabled: false, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return { enabled: false };
  }
}

/** Turns the API on or off (remembered), on the network screens' port. */
export async function configureApi(enabled: boolean) {
  if (!desktop?.api) throw new Error('Other apps and devices need the desktop app.');
  const status = await desktop.api.configure({ enabled, port: loadNetworkSettings().port });
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ enabled }));
  return status;
}

const day = (d: unknown) => {
  const t = new Date(d as string);
  return Number.isNaN(t.getTime()) ? '' : `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

/** A service as other apps see it: its order, never its pictures. */
export function serviceSummary(s: Service) {
  return {
    id: s.id,
    name: s.name,
    date: day(s.date),
    time: s.startTime ?? null,
    type: s.type ?? null,
    parts: s.sections.map((sec) => ({ name: sec.name, items: sec.subsections.map((it) => ({ id: it.id, name: it.name, slides: it.slides.length })) })),
  };
}

let started = false;

export function startLocalApiModule(): void {
  if (started || !desktop?.api) return;
  started = true;
  const api = desktop.api;
  subscribe(
    '*',
    (event) => {
      try {
        api.event(event);
      } catch {
        // An event that can't be passed on is skipped
      }
    },
    { fromOtherWindows: false },
  );
  const tell = () => api.setModules(listModules());
  tell();
  subscribe('module.registered', tell, { fromOtherWindows: false });

  answer('services.list', async (body) => {
    const date = typeof body.date === 'string' ? body.date : null;
    const services = (await ServiceStorage.getServices()).filter((s) => !s.isTemplate && (!date || day(s.date) === date));
    return { services: services.map(serviceSummary) };
  });

  // A service package sent in (1.19.6): becomes, or updates, a service of that day
  answer('services.receive', async (body) => {
    try {
      const got = await receivePackage(body.package, { app: typeof body.app === 'string' ? body.app : undefined });
      toast.success(`${got.service.name} ${got.created ? 'arrived' : 'was updated'} from ${got.service.from?.app ?? 'another app'}`, {
        description: got.warnings.length ? `${got.warnings.length} thing${got.warnings.length === 1 ? '' : 's'} to check: ${got.warnings[0]}` : 'It is in Services, ready for its day.',
        duration: 10_000,
      });
      return { serviceId: got.service.id, created: got.created, songsAdded: got.songsAdded, warnings: got.warnings };
    } catch (error) {
      if (error instanceof PackageError) throw new CommandError(400, error.message);
      throw error;
    }
  });
  // A sermon from the pulpit (1.19.30): becomes the sermon part of each service it is for
  const toldAbout = new Set<string>();
  answer('services.sermon', async (body) => {
    let pkg;
    try {
      pkg = parseSermonPackage(body.sermon);
    } catch (error) {
      throw new CommandError(400, (error as Error).message);
    }
    const all = await ServiceStorage.getServices();
    const targets = all.filter((s) => pkg.services.includes(s.id));
    if (!targets.length) throw new CommandError(404, 'The service this sermon is for isn’t in the booth any more. Choose its service again.');
    const { items, missing } = await itemsOf(pkg, scriptureSlidesFor);
    for (const s of targets) await ServiceStorage.saveService({ ...s, sections: putSermon(s.sections, pkg.id, items) }, { by: typeof body.app === 'string' ? body.app : 'The pulpit' });
    const names = targets.map((s) => `${s.name} · ${s.startTime}`);
    // Said once per sermon: it is sent again as the preacher writes
    if (!toldAbout.has(pkg.id)) {
      toldAbout.add(pkg.id);
      toast.success(`“${pkg.title}” arrived from ${typeof body.app === 'string' ? body.app : 'the pulpit'}`, { description: `In ${names.join(' and ')}. Its scriptures are expected when the sermon comes.` });
    }
    return { services: names, missing };
  });
  answer('services.package', async (body) => {
    const service = (await ServiceStorage.getServices()).find((s) => s.id === body.id);
    if (!service) throw new CommandError(404, 'No such service.');
    return packageFromService(service);
  });

  api.onCommand(async ({ id, command, body, by }) => {
    const result = await ask(command, body ?? {});
    // Which device did it: said on the live screen until something else goes up (1.19.29)
    if (by && result.ok) noteRemote(by, command, body ?? {});
    void api.reply(id, result);
  });

  if (loadApiSettings().enabled) configureApi(true).catch(() => {});
}
