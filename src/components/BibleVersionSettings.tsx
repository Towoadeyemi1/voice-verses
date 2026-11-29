import { useEffect, useState } from 'react';
import { BIBLE_VERSIONS, BibleVersionType } from '@/types/bibleVersion';
import { BibleParser } from '@/lib/bibleParser';
import { readBibleFile } from '@/lib/bibleFiles';
import { toast } from 'sonner';
import { ApiBibleSettings } from './ApiBibleSettings';
import { chosenApiBibles } from '@/lib/onlineBibles';
import { Check, Download, Upload } from 'lucide-react';
import { Hint, List, Row, Section } from './settings/kit';
import { addBible, addedBibles, addedVersion, ADDED_BIBLES_CHANGED, isAddedVersion, newAddedId, removeBible } from '@/lib/addedBibles';
import { FREE_BIBLES, FreeBible } from '@/lib/freeBibles';
import { desktop } from '@/lib/desktop';

interface BibleVersionSettingsProps {
  currentVersion: BibleVersionType;
  onVersionChange: (version: BibleVersionType) => void;
}

export const BibleVersionSettings = ({ currentVersion, onVersionChange }: BibleVersionSettingsProps) => {
  const [selectedVersion, setSelectedVersion] = useState<BibleVersionType>(currentVersion);
  const [esvApiKey, setEsvApiKey] = useState('');
  const [nltApiKey, setNltApiKey] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  /** The Bibles the church added (1.19.24): free translations and files, each on this computer */
  const [added, setAdded] = useState(addedBibles);
  /** A free translation being added: how far it has got (0–100), or its problem */
  const [adding, setAdding] = useState<Record<string, number | string>>({});
  /** A Bible about to be removed (Remove asks once) */
  const [removing, setRemoving] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => setAdded(addedBibles());
    window.addEventListener(ADDED_BIBLES_CHANGED, refresh);
    return () => window.removeEventListener(ADDED_BIBLES_CHANGED, refresh);
  }, []);
  const [isTestingEsv, setIsTestingEsv] = useState(false);
  const [isTestingNlt, setIsTestingNlt] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [apiBibles, setApiBibles] = useState(chosenApiBibles);

  const handleVersionChange = (version: BibleVersionType, quiet = false) => {
    setSelectedVersion(version);
    onVersionChange(version);
    BibleParser.setVersion(version);
    if (quiet) return;
    // An added Bible goes by its own name
    if (isAddedVersion(version)) {
      const own = addedBibles().find((b) => `added:${b.id}` === version);
      if (own) toast.success('Bible version changed', { description: `Now using ${own.name}` });
      return;
    }
    const versionInfo = BIBLE_VERSIONS.find(v => v.id === version);
    const apiBible = apiBibles.find((b) => `api:${b.id}` === version);
    toast.success('Bible version changed', {
      description: `Now using ${versionInfo?.fullName ?? apiBible?.name ?? version}`,
    });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      // OSIS, USFX, Zefania, USFM (or a .zip of them) and JSON, read on this computer (1.19.15)
      const bible = readBibleFile(file.name, new Uint8Array(await file.arrayBuffer()));
      // The same Bible again (by its name) replaces it; otherwise it is added beside the others
      const same = addedBibles().find((b) => b.source === 'file' && b.name === bible.name);
      const id = same?.id ?? newAddedId(bible.abbreviation);
      await addBible(bible.books, { id, abbreviation: bible.abbreviation, name: bible.name, verses: bible.verses, source: 'file' });
      handleVersionChange(addedVersion(id) as BibleVersionType, true);
      const left = bible.leftOut.length ? ` ${bible.leftOut.length} book${bible.leftOut.length === 1 ? '' : 's'} outside the 66 (such as the Apocrypha) were left out.` : '';
      const missing = bible.missing.length ? ` It doesn’t have ${bible.missing.length === 66 - 27 ? 'the Old Testament' : bible.missing.length === 27 ? 'the New Testament' : `${bible.missing.length} of the 66 books`}; verses from those come from the KJV.` : '';
      toast.success(`${bible.name} added`, {
        description: `${bible.verses.toLocaleString()} verses, shown as ${bible.abbreviation}.${missing}${left}`,
        duration: 9000,
      });
    } catch (error) {
      toast.error('This Bible file couldn’t be added', {
        description: error instanceof Error ? error.message : 'Voice Verses couldn’t read it.',
      });
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  const handleTestEsvApiKey = async () => {
    if (!esvApiKey.trim()) {
      toast.error('Please enter an API key first');
      return;
    }

    setIsTestingEsv(true);
    try {
      const response = await fetch(
        'https://api.esv.org/v3/passage/text/?q=John+3:16&include-headings=false&include-footnotes=false&include-verse-numbers=false&include-short-copyright=false&include-passage-references=false',
        {
          headers: {
            'Authorization': `Token ${esvApiKey}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        if (data.passages?.[0]) {
          toast.success('ESV API key is valid!', {
            description: 'Your key is working correctly',
          });
        } else {
          toast.error('Invalid response from ESV API');
        }
      } else {
        toast.error('Invalid ESV API key', {
          description: `Error: ${response.status} - ${response.statusText}`,
        });
      }
    } catch (error) {
      toast.error('Failed to test ESV API key', {
        description: error instanceof Error ? error.message : 'Network error',
      });
    } finally {
      setIsTestingEsv(false);
    }
  };

  const handleTestNltApiKey = async () => {
    if (!nltApiKey.trim()) {
      toast.error('Please enter an API key first');
      return;
    }

    setIsTestingNlt(true);
    try {
      const response = await fetch(
        `https://api.nlt.to/api/passages?ref=John+3:16&key=${nltApiKey}&version=NLT`
      );

      if (response.ok) {
        const text = await response.text();
        if (text && text.length > 0) {
          toast.success('NLT API key is valid!', {
            description: 'Your key is working correctly',
          });
        } else {
          toast.error('Invalid response from NLT API');
        }
      } else {
        toast.error('Invalid NLT API key', {
          description: `Error: ${response.status} - ${response.statusText}`,
        });
      }
    } catch (error) {
      toast.error('Failed to test NLT API key', {
        description: error instanceof Error ? error.message : 'Network error',
      });
    } finally {
      setIsTestingNlt(false);
    }
  };

  const handleSaveEsvApiKey = () => {
    if (esvApiKey.trim()) {
      BibleParser.setApiKey('esv', esvApiKey);
      toast.success('ESV API key saved');
    }
  };

  const handleSaveNltApiKey = () => {
    if (nltApiKey.trim()) {
      BibleParser.setApiKey('nlt', nltApiKey);
      toast.success('NLT API key saved');
    }
  };

  const handleExportVersion = async () => {
    if (BibleParser.isOnline(selectedVersion)) {
      toast.error('Cannot export API-based versions', {
        description: 'Only offline versions (KJV, ASV, WEB) can be exported',
      });
      return;
    }

    setIsExporting(true);
    try {
      const data = await BibleParser.exportCurrentVersion();
      if (!data) {
        toast.error('No data to export');
        return;
      }

      // Create downloadable JSON file
      const jsonString = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      // Trigger download
      const link = document.createElement('a');
      link.href = url;
      link.download = `${selectedVersion}-bible-export.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success('Bible version exported!', {
        description: `${selectedVersion.toUpperCase()} downloaded successfully`,
      });
    } catch (error) {
      toast.error('Export failed', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    } finally {
      setIsExporting(false);
    }
  };

  /** One click: the desktop app downloads it from eBible.org; it is read here and every book checked */
  const addFree = async (b: FreeBible) => {
    if (!desktop?.bibles) return;
    setAdding((a) => ({ ...a, [b.id]: 0 }));
    const stop = desktop.bibles.onProgress((p) => p.id === b.ebible && setAdding((a) => (typeof a[b.id] === 'number' ? { ...a, [b.id]: p.pct } : a)));
    try {
      const bytes = await desktop.bibles.download(b.ebible);
      const bible = readBibleFile(`${b.ebible}.zip`, bytes);
      if (bible.missing.length) throw new Error(`It is missing ${bible.missing.length} book${bible.missing.length === 1 ? '' : 's'} (${bible.missing.slice(0, 3).join(', ')}), so it wasn’t added.`);
      await addBible(bible.books, { id: b.id, abbreviation: b.abbreviation, name: b.name, verses: bible.verses, source: 'ebible', licence: 'Public domain' });
      setAdding(({ [b.id]: _done, ...rest }) => rest);
      toast.success(`${b.name} added`, { description: `${bible.verses.toLocaleString()} verses, on this computer. Choose ${b.abbreviation} above, or from the live screen’s translation switch.` });
    } catch (error) {
      setAdding((a) => ({ ...a, [b.id]: error instanceof Error ? error.message : 'It couldn’t be added.' }));
    } finally {
      stop();
    }
  };

  const remove = async (id: string) => {
    const was = addedBibles().find((b) => b.id === id);
    await removeBible(id);
    setRemoving(null);
    if (selectedVersion === addedVersion(id)) handleVersionChange('kjv', true);
    toast(`${was?.name ?? 'The Bible'} removed from this computer`, { description: was?.source === 'ebible' ? 'Add it again any time, below.' : undefined });
  };

  const offline = BIBLE_VERSIONS.filter((v) => v.isOffline && v.id !== 'custom');
  const card = (id: BibleVersionType, name: string, detail: string, isAdded = false) => (
    <button key={id} type="button" role="radio" aria-checked={selectedVersion === id} className="st-choice" onClick={() => handleVersionChange(id)} data-version={id}>
      <b>
        {name}
        {isAdded && <span className="st-pill">Added</span>}
      </b>
      <span>{detail}</span>
    </button>
  );

  return (
    <>
      <Section title="On this computer" aside="Always works, no internet needed">
        <div className="st-choices" role="radiogroup" aria-label="Bible translation" data-bibles-here>
          {offline.map((v) => card(v.id, v.name, v.fullName))}
          {added.map((b) => card(addedVersion(b.id) as BibleVersionType, b.abbreviation, b.name, true))}
        </div>
        <Hint>The live screen’s translation switch lists every one of these, so you can change in the middle of a reading.</Hint>
        {(['kjv', 'asv', 'web'].includes(selectedVersion) || isAddedVersion(selectedVersion)) && (
          <button type="button" className="st-btn ghost self-start" onClick={handleExportVersion} disabled={isExporting}>
            <Upload />
            {isExporting ? 'Saving…' : `Save ${BibleParser.getVersionLabel(selectedVersion)} as a file`}
          </button>
        )}
      </Section>

      <Section title="Free translations to add" aside="Public domain. Added once, then they work without the internet">
        <List label="Free translations">
          {FREE_BIBLES.map((b) => {
            const have = added.some((a) => a.id === b.id);
            const state = adding[b.id];
            return (
              <Row
                key={b.id}
                title={
                  <>
                    {b.name} <span className="st-pill">{b.abbreviation}</span>
                  </>
                }
                desc={typeof state === 'string' ? <span className="st-field-problem" role="alert">{state}</span> : `${b.about} ${b.megabytes} MB.`}
                data-free-bible={b.id}
              >
                {have ? (
                  <span className="st-state on" data-added>
                    <Check className="inline w-3.5 h-3.5 -mt-0.5 mr-1" aria-hidden="true" />
                    Added
                  </span>
                ) : typeof state === 'number' ? (
                  <span className="st-state" aria-live="polite" data-adding>
                    Adding… {state}%
                  </span>
                ) : (
                  <button type="button" className="st-btn" onClick={() => void addFree(b)} disabled={!desktop?.bibles} data-add-free>
                    <Download />
                    {typeof state === 'string' ? 'Try again' : 'Add'}
                  </button>
                )}
              </Row>
            );
          })}
        </List>
        <Hint>
          {desktop?.bibles
            ? 'From eBible.org. Adding needs the internet once; the desktop app downloads it and checks every book is there.'
            : 'From eBible.org. Adding them needs the desktop app, which downloads each one and checks every book is there.'}
        </Hint>
      </Section>

      <Section title="Your Bibles" aside="Added to this computer">
        <List label="Your Bibles">
          {added.map((b) => (
            <Row
              key={b.id}
              title={
                <>
                  {b.name} <span className="st-pill">{b.abbreviation}</span>
                </>
              }
              desc={`${b.verses.toLocaleString()} verses · ${b.source === 'ebible' ? 'from eBible.org · public domain' : 'from a file'}`}
              data-your-bible={b.id}
            >
              {removing === b.id ? (
                <>
                  <button type="button" className="st-btn" onClick={() => setRemoving(null)}>
                    Keep it
                  </button>
                  <button type="button" className="st-btn danger" onClick={() => void remove(b.id)} data-remove-confirm>
                    Remove {b.abbreviation}
                  </button>
                </>
              ) : (
                <button type="button" className="st-btn ghost" onClick={() => setRemoving(b.id)} data-remove>
                  Remove
                </button>
              )}
            </Row>
          ))}
          <Row title="Add a Bible file" desc="OSIS, USFX, Zefania or USFM (a file, or a .zip), or JSON. Only a Bible your church may use: public domain, or licensed to you.">
            <label className="st-btn">
              <Upload />
              {isUploading ? 'Adding…' : 'Choose file'}
              <input id="custom-bible" type="file" accept=".json,.xml,.osis,.usfx,.usfm,.sfm,.zip,.txt" onChange={handleFileUpload} disabled={isUploading} className="hidden" data-bible-file />
            </label>
          </Row>
        </List>
      </Section>

      <Section title="Over the internet" aside="Licensed translations, read when shown and never stored">
        <div className="st-choices" role="radiogroup" aria-label="Online Bible translation">
          {BIBLE_VERSIONS.filter((v) => v.requiresApi).map((v) => card(v.id, v.name, v.fullName.replace(' (Online)', '') + ' · needs a free key'))}
          {apiBibles.map((b) => card(`api:${b.id}` as BibleVersionType, b.abbreviation, `${b.name} · API.Bible`))}
        </div>
        {selectedVersion === 'esv' && (
          <List plain>
            <Row title="ESV key" desc={<>Free for church use from <a href="https://api.esv.org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">api.esv.org</a>.</>}>
              <input id="esv-api-key" className="st-input w-56" type="password" placeholder="Paste the key" value={esvApiKey} onChange={(e) => setEsvApiKey(e.target.value)} aria-label="ESV key" />
              <button type="button" className="st-btn" onClick={handleTestEsvApiKey} disabled={isTestingEsv}>
                {isTestingEsv ? 'Testing…' : 'Test'}
              </button>
              <button type="button" className="st-btn primary" onClick={handleSaveEsvApiKey}>
                Save
              </button>
            </Row>
          </List>
        )}
        {selectedVersion === 'nlt' && (
          <List plain>
            <Row title="NLT key" desc={<>Free for church use from <a href="https://api.nlt.to" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">api.nlt.to</a>.</>}>
              <input id="nlt-api-key" className="st-input w-56" type="password" placeholder="Paste the key" value={nltApiKey} onChange={(e) => setNltApiKey(e.target.value)} aria-label="NLT key" />
              <button type="button" className="st-btn" onClick={handleTestNltApiKey} disabled={isTestingNlt}>
                {isTestingNlt ? 'Testing…' : 'Test'}
              </button>
              <button type="button" className="st-btn primary" onClick={handleSaveNltApiKey}>
                Save
              </button>
            </Row>
          </List>
        )}
        <ApiBibleSettings onChange={() => setApiBibles(chosenApiBibles())} />
      </Section>
    </>
  );
};
