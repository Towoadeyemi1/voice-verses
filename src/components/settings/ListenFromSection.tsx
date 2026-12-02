import { useEffect, useState } from 'react';
import { desktop } from '@/lib/desktop';
import { loadSpeechSettings } from '@/speech';
import { deviceSound, loadListenFrom, saveListenFrom, type ListenFrom } from '@/speech/remoteVoice';
import { List, Note, Row, Section } from './kit';

/**
 * Where the preacher's voice comes from (1.19.32, approved mock-up docs/design/pulpit-connection.html,
 * screen 5): the desk, a paired device (the preacher's own microphone through their laptop or iPad),
 * or the desk with the device taking over when the desk goes quiet.
 */
export function ListenFromSection() {
  const [from, setFrom] = useState<ListenFrom>(loadListenFrom);
  const [sound, setSound] = useState(deviceSound);
  const [named, setNamed] = useState<string | null>(null);
  useEffect(() => {
    const t = setInterval(() => setSound(deviceSound()), 1000);
    void desktop?.api?.status().then((s) => setNamed(s.listeningTo ?? s.devices.find((d) => d.scopes.includes('control') && !d.stopped)?.name ?? null));
    return () => clearInterval(t);
  }, []);
  if (!desktop?.api) return null;
  const device = sound.device ?? named;
  const choose = (v: ListenFrom) => {
    saveListenFrom(v);
    setFrom(v);
  };
  const builtin = loadSpeechSettings().speechEngine === 'builtin';
  const options: { id: ListenFrom; title: string; desc: string }[] = [
    { id: 'desk', title: 'The desk (the microphone below)', desc: 'Recommended when the preacher’s microphone goes to the desk: the fewest things to fail.' },
    { id: 'device', title: device ? `${device}: the preacher’s own microphone` : 'The preacher’s laptop or iPad', desc: 'For a preacher whose microphone isn’t on the desk, or a room without a desk. On the preacher’s computer: Listen with this computer.' },
    { id: 'desk-then-device', title: 'The desk, and the device if the desk goes quiet', desc: 'Switches by itself after 10 seconds of quiet on the desk, and back when it returns. The live screen says which it is listening to.' },
  ];
  return (
    <Section title="Where the preacher’s voice comes from" aside="One at a time" data-listen-from>
      <List label="Where the preacher’s voice comes from">
        {options.map((o) => (
          <Row
            key={o.id}
            onClick={() => choose(o.id)}
            lead={<span className={`st-radio ${from === o.id ? 'on' : ''}`} aria-hidden="true" />}
            title={o.title}
            desc={o.desc}
            data-listen-from-option={o.id}
            data-chosen={from === o.id ? 'yes' : undefined}
          >
            {from === o.id && <span className="sr-only">Chosen</span>}
            {o.id === 'device' && sound.flowing && <span className="st-pill accent" data-device-sound>Hearing the preacher</span>}
          </Row>
        ))}
      </List>
      {from !== 'desk' && !builtin && <Note warn>The preacher’s device needs listening On this computer (How speech is heard, below).</Note>}
      {from !== 'desk' && builtin && !sound.flowing && <Note>Nothing is coming from a device yet. On the preacher’s computer, In the pulpit: Listen with this computer. If its sound stops during a service, the booth check says so.</Note>}
    </Section>
  );
}
