import { Service, MediaItem } from '@/types/service';
import { indexedDBService } from './indexedDBService';
import { notifyLocalChange, setDeletion } from './library/localChanges';
import { publish } from '@/core/bus';
import { logChange, logging, loadPeople } from './people';
import { describeMediaChange, describeServiceChange } from './changeWords';

const SERVICES_KEY = 'cornerstone-services';
const MEDIA_KEY = 'cornerstone-media';

/** The service last opened in the Service Builder or Presenter */
export const LAST_SERVICE_KEY = 'voice-verses-last-service';

export interface SaveOptions {
  /** The change came from the library folder: keep its timestamp and don't sync it back */
  fromSync?: boolean;
  /** Who made it when not the person at the booth: another app, the pulpit (Who changed what, 1.19.38) */
  by?: string;
}

/** Who changed what (1.19.38): changes made here, while Ask who is at the booth is on */
const noting = (options?: SaveOptions) => !options?.fromSync && logging() && loadPeople().enabled;


function stamp<T extends { updatedAt?: string }>(item: T, options?: SaveOptions): T {
  return options?.fromSync ? item : { ...item, updatedAt: new Date().toISOString() };
}

/** A service's date as text for the event bus ("" when it can't be read) */
const isoDate = (d: unknown): string => {
  const t = new Date(d as string);
  return Number.isNaN(t.getTime()) ? '' : t.toISOString();
};

export class ServiceStorage {
  static async getServices(): Promise<Service[]> {
    try {
      // Try IndexedDB first
      const services = await indexedDBService.getServices();
      if (services.length > 0) {
        return services.map((s: any) => {
          // Migrate old structure to new section-based structure
          if (s.slides && !s.sections) {
            return {
              ...s,
              date: new Date(s.date),
              sections: [{
                id: 'legacy',
                name: 'Service',
                subsections: [{
                  id: 'legacy-main',
                  name: 'Main',
                  slides: s.slides,
                }],
              }],
            };
          }
          return {
            ...s,
            date: new Date(s.date),
          };
        });
      }
      
      // Fallback to localStorage for migration
      const data = localStorage.getItem(SERVICES_KEY);
      if (!data) return [];
      const localServices = JSON.parse(data);
      const migratedServices = localServices.map((s: any) => {
        if (s.slides && !s.sections) {
          return {
            ...s,
            date: new Date(s.date),
            sections: [{
              id: 'legacy',
              name: 'Service',
              subsections: [{
                id: 'legacy-main',
                name: 'Main',
                slides: s.slides,
              }],
            }],
          };
        }
        return {
          ...s,
          date: new Date(s.date),
        };
      });
      
      // Migrate to IndexedDB
      if (migratedServices.length > 0) {
        await indexedDBService.saveServices(migratedServices);
        localStorage.removeItem(SERVICES_KEY); // Clear old data
      }
      
      return migratedServices;
    } catch (error) {
      // Never an empty list in place of a read that failed: saving after it would write over everything
      // that is stored (saves replace the whole list). The page says so and offers Try again (1.19.23).
      console.error('Error getting services:', error);
      throw error;
    }
  }

  static async saveService(service: Service, options?: SaveOptions): Promise<void> {
    service = stamp(service, options);
    try {
      const services = await this.getServices();
      const index = services.findIndex(s => s.id === service.id);
      const before = index >= 0 ? services[index] : null;
      if (index >= 0) {
        services[index] = service;
      } else {
        services.push(service);
      }
      await indexedDBService.saveServices(services);
      if (noting(options) && !service.sample) {
        const words = describeServiceChange(before, service);
        if (words) logChange({ part: 'services', ...words, by: options?.by, undo: { type: 'service', id: service.id, before, after: service }, coalesce: `service:${service.id}` });
      }
    } catch (error) {
      console.error('Error saving service:', error);
      throw error;
    }
    if (!options?.fromSync) {
      setDeletion('services', service.id, null);
      notifyLocalChange();
    }
    publish('service.updated', { id: service.id, name: service.name, date: isoDate(service.date), type: service.type, template: !!service.isTemplate }, 'services');
  }

  static async deleteService(id: string, options?: SaveOptions): Promise<void> {
    try {
      const services = await this.getServices();
      const filtered = services.filter(s => s.id !== id);
      await indexedDBService.saveServices(filtered);
      const before = services.find((s) => s.id === id);
      if (noting(options) && before && !before.sample) {
        logChange({ part: 'services', what: `removed ${before.isTemplate ? 'the template ' : ''}“${before.name}”`, detail: 'Services', by: options?.by, undo: { type: 'service', id, before, after: null } });
      }
      if (!options?.fromSync) {
        setDeletion('services', id, new Date().toISOString());
        notifyLocalChange();
      }
      publish('service.deleted', { id }, 'services');
    } catch (error) {
      console.error('Error deleting service:', error);
      throw error;
    }
  }

  static async getServicesByDate(date: Date): Promise<Service[]> {
    const services = await this.getServices();
    return services.filter(s => 
      s.date.toDateString() === date.toDateString()
    );
  }

  static async getTemplates(): Promise<Service[]> {
    const services = await this.getServices();
    return services.filter(s => s.isTemplate);
  }

  static async getMedia(): Promise<MediaItem[]> {
    try {
      // Try IndexedDB first
      const items = await indexedDBService.getMedia();
      if (items.length > 0) {
        return items;
      }
      
      // Fallback to localStorage for migration
      const data = localStorage.getItem(MEDIA_KEY);
      if (!data) return [];
      const localItems = JSON.parse(data);
      const migratedItems = localItems.map((m: any) => ({
        ...m,
        createdAt: new Date(m.createdAt),
      }));
      
      // Migrate to IndexedDB
      if (migratedItems.length > 0) {
        await indexedDBService.saveMedia(migratedItems);
        localStorage.removeItem(MEDIA_KEY);
      }
      
      return migratedItems;
    } catch (error) {
      // Never an empty list in place of a read that failed: saving after it would write over everything
      // that is stored (saves replace the whole list). The page says so and offers Try again (1.19.23).
      console.error('Error getting media:', error);
      throw error;
    }
  }

  static async saveMediaItem(item: MediaItem, options?: SaveOptions): Promise<void> {
    item = stamp(item, options);
    try {
      const items = await this.getMedia();
      const index = items.findIndex(m => m.id === item.id);
      const before = index >= 0 ? items[index] : null;
      if (index >= 0) {
        items[index] = item;
      } else {
        items.push(item);
      }
      await indexedDBService.saveMedia(items);
      if (noting(options)) {
        const words = describeMediaChange(before, item);
        if (words) logChange({ part: item.type === 'song' ? 'songs' : 'media', ...words, by: options?.by, undo: { type: 'media', id: item.id, before, after: item }, coalesce: `media:${item.id}` });
      }
    } catch (error) {
      console.error('Error saving media item:', error);
      throw error;
    }
    if (!options?.fromSync) {
      setDeletion('media', item.id, null);
      notifyLocalChange();
    }
    publish('media.updated', { id: item.id, kind: item.type, name: item.name }, 'library');
  }

  static async deleteMediaItem(id: string, options?: SaveOptions): Promise<void> {
    try {
      const items = await this.getMedia();
      const filtered = items.filter(m => m.id !== id);
      await indexedDBService.saveMedia(filtered);
      const before = items.find((m) => m.id === id);
      if (noting(options) && before) {
        logChange({ part: before.type === 'song' ? 'songs' : 'media', what: `removed ${before.type === 'song' ? 'the song' : 'the picture'} “${before.name}”`, detail: before.type === 'song' ? 'Songs' : 'Media', by: options?.by, undo: before.type === 'video' ? undefined : { type: 'media', id, before, after: null } });
      }
      // A video's file is stored separately
      await indexedDBService.deleteFile(id).catch(() => {});
      if (!options?.fromSync) {
        setDeletion('media', id, new Date().toISOString());
        notifyLocalChange();
      }
      publish('media.deleted', { id }, 'library');
    } catch (error) {
      console.error('Error deleting media item:', error);
      throw error;
    }
  }

  static async getMediaByType(type: 'image' | 'song'): Promise<MediaItem[]> {
    const media = await this.getMedia();
    return media.filter(m => m.type === type);
  }
}
