/**
 * What is wrong with an address or port typed for another computer, in words (1.19.23, a field
 * that's wrong: approved mock-up docs/design/cards-and-states.html), or null when it looks right.
 * An empty address means this computer.
 */
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

export function addressProblem(host: string): string | null {
  const h = host.trim();
  if (!h) return null;
  if (/^[\d.]+$/.test(h)) {
    const parts = h.split('.');
    if (parts.length !== 4) return `This address has ${WORDS[parts.length] ?? parts.length} number${parts.length === 1 ? '' : 's'}. It needs four, like 192.168.1.20: ProPresenter shows it in Settings → Network.`;
    if (parts.some((p) => p === '' || Number(p) > 255)) return 'Each number in the address is from 0 to 255, with one dot between them, like 192.168.1.20.';
    return null;
  }
  if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i.test(h)) return null; // a computer's name, e.g. mac-mini.local
  return 'An address is four numbers with dots, like 192.168.1.20, or a computer’s name, like mac-mini.local.';
}

export function portProblem(port: string): string | null {
  const p = port.trim();
  if (!p) return null;
  const n = Number(p);
  if (!/^\d+$/.test(p) || n < 1 || n > 65535) return 'The port is a number from 1 to 65535: ProPresenter shows it in Settings → Network.';
  return null;
}
