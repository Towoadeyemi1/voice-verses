import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Star, User, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Loading, Problem } from '@/components/states';
import { Sq, type Tint } from '@/components/settings/kit';
import { people as loadMembers, type Member, type MyChurch } from '@/lib/online/api';
import { addToTeam, events as loadEvents, places as loadPlaces, teams as loadTeams, type Team } from '@/lib/online/teams';
import type { OnlineEvent, Place } from '@/lib/online/schedule';
import { dayOf } from '@/lib/online/schedule';
import { chooseTeam, choosePerson, groups as loadGroups, makeGroup, moveToTeam, removeGroup, renameGroup } from '@/lib/online/groups';
import { ChecklistsPanel } from './Checklists';
import { andList, datesToCome, groupLine, groupPeople, leavingWords, movedWords, moveWords, type Group } from '@/lib/online/groupWords';

const say = (e: unknown) => toast.error((e as Error).message);
const TINT: Record<Group['kind'], Tint> = { all_workers: 'gold', heads: 'violet', chosen: 'blue' };
const ICON = { all_workers: Users, heads: Star, chosen: User };

interface Data {
  teams: Team[];
  groups: Group[];
  members: Member[];
  events: OnlineEvent[];
}

/**
 * Groups and people (approved mock-up docs/design/serving-teams.html, screen 8; D58): groups of
 * people from any team, to message together, and a person's teams, with Move and Add to another
 * team. Admins look after groups; an admin, or someone who leads both teams, moves people.
 */
export function GroupsPage({ church }: { church: MyChurch }) {
  const [params, setParams] = useSearchParams();
  const isAdmin = church.role !== 'member';
  const [data, setData] = useState<Data | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [newName, setNewName] = useState('');
  const open = params.get('group');

  const load = useCallback(async () => {
    try {
      const now = Date.now();
      const [t, g, m, ev] = await Promise.all([
        loadTeams(church.churchId),
        loadGroups(church.churchId),
        loadMembers(church.churchId).catch(() => [] as Member[]),
        loadEvents(church.churchId, new Date(now), new Date(now + 366 * 86_400_000)),
      ]);
      setData({ teams: t, groups: g, members: m, events: ev });
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church.churchId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (problem) return <Problem title="Groups didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (!data) return <Loading label="Opening groups" rows={4} />;

  const make = async () => {
    try {
      const id = await makeGroup(church.churchId, newName, church.memberId);
      toast.success(`${newName.trim()} is made. Choose who is in it.`);
      setNewName('');
      setMaking(false);
      setParams((p) => (p.set('group', id), p));
      await load();
    } catch (e) {
      say(e);
    }
  };

  return (
    <>
      <div className="on-head">
        <span>
          <h1 className="on-h">Groups and people</h1>
          <p className="on-sub">Groups are people from any team, to message together. A person can be on several teams; move them and what they served stays with them.</p>
        </span>
      </div>
      <div className="on-pair on-groups">
        <div className="on-side">
          <div className="on-row-head">
            <span>
              <b className="on-h2">Groups</b>
              <span className="on-hint">People from any team, to message together. A group has no schedule of its own.</span>
            </span>
            {isAdmin && !making && (
              <button type="button" className="st-btn primary" onClick={() => setMaking(true)} data-online-make-group>
                Make a group
              </button>
            )}
          </div>
          {making && (
            <div className="on-card" data-online-new-group>
              <label className="on-field">
                The group’s name
                <input className="st-input" value={newName} maxLength={80} onChange={(e) => setNewName(e.target.value)} placeholder="Ministers and pastors" autoFocus data-online-group-name />
              </label>
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="st-btn primary" disabled={!newName.trim()} onClick={() => void make()} data-online-group-make>
                  Make it
                </button>
                <button type="button" className="st-btn ghost" onClick={() => (setMaking(false), setNewName(''))}>
                  Cancel
                </button>
              </span>
            </div>
          )}
          <div className="on-list" data-online-groups>
            {data.groups.length === 0 && (
              <div className="on-person">
                <span />
                <span className="d">You aren’t in a group yet.</span>
              </div>
            )}
            {data.groups.map((g) => (
              <GroupRow
                key={g.id}
                church={church}
                group={g}
                data={data}
                open={open === g.id}
                onOpen={(on) => setParams((p) => (on ? p.set('group', g.id) : p.delete('group'), p))}
                onChanged={() => void load()}
              />
            ))}
          </div>
        </div>
        <PersonTeams church={church} data={data} onChanged={() => void load()} />
      </div>
    </>
  );
}

function GroupRow({ church, group, data, open, onOpen, onChanged }: { church: MyChurch; group: Group; data: Data; open: boolean; onOpen: (on: boolean) => void; onChanged: () => void }) {
  const isAdmin = church.role !== 'member';
  const [name, setName] = useState(group.name);
  const [sure, setSure] = useState(false);
  const Icon = ICON[group.kind];
  const act = (f: () => Promise<unknown>, done?: string) => void f().then(() => (done && toast.success(done), onChanged()), say);
  const inIt = groupPeople(group, data.teams);
  const people = data.members.filter((m) => m.status !== 'left').sort((a, b) => a.name.localeCompare(b.name));
  const nobody = inIt.size === 0;

  return (
    <div data-online-group={group.name}>
      <div className="on-person">
        <Sq tint={TINT[group.kind]} icon={Icon} size="lg" />
        <span>
          <span className="t">{group.name}</span>
          <span className="d" data-online-group-line>
            {isAdmin || group.kind !== 'chosen' ? groupLine(group, data.teams) : 'You are in it'}
          </span>
        </span>
        <span className="acts">
          {isAdmin && group.kind === 'chosen' && (
            <button type="button" className="st-btn ghost" aria-expanded={open} onClick={() => onOpen(!open)} data-online-group-change={group.name}>
              {open ? 'Done' : 'Change'}
            </button>
          )}
          {nobody ? null : (
            <Link className="st-btn soft" style={{ textDecoration: 'none' }} to={`/online/messages?group=${group.id}`} data-online-group-message={group.name}>
              Message
            </Link>
          )}
        </span>
      </div>
      {open && isAdmin && group.kind === 'chosen' && (
        <div className="on-more" data-online-group-edit>
          <span className="row">
            <input className="st-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="The group’s name" style={{ flex: '1 1 200px', minHeight: 40 }} />
            <button type="button" className="st-btn" disabled={!name.trim() || name.trim() === group.name} onClick={() => act(() => renameGroup(group.id, name), `Renamed ${name.trim()}.`)}>
              Rename
            </button>
          </span>
          <span className="on-hint">Whole teams: everyone on them now, and whoever joins later.</span>
          <span className="on-chips" role="group" aria-label="Whole teams in it">
            {data.teams.map((t) => {
              const on = group.teams.includes(t.id);
              return (
                <button key={t.id} type="button" className="on-chip" aria-pressed={on} onClick={() => act(() => chooseTeam(group.id, t.id, !on))} data-online-group-team={t.name}>
                  {on ? '✓ ' : ''}
                  {t.name}
                </button>
              );
            })}
          </span>
          <span className="on-hint">Chosen by name, from any team or none.</span>
          <span className="on-chips" role="group" aria-label="People chosen by name">
            {people.map((m) => {
              const on = group.people.includes(m.id);
              const byTeam = !on && inIt.has(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  className="on-chip"
                  aria-pressed={on || byTeam}
                  disabled={byTeam}
                  title={byTeam ? 'In it with a whole team' : undefined}
                  onClick={() => act(() => choosePerson(group.id, m.id, !on))}
                  data-online-group-person={m.name}
                >
                  {on || byTeam ? '✓ ' : ''}
                  {m.name}
                  {byTeam ? ' (with a team)' : ''}
                </button>
              );
            })}
          </span>
          <ChecklistsPanel church={church} owner={{ kind: 'group', group }} runs />
          <span className="row">
            {sure ? (
              <>
                <button type="button" className="st-btn" onClick={() => act(() => removeGroup(group.id), `${group.name} is removed. Its messages go with it.`)} data-online-group-remove-yes>
                  Remove {group.name} and its messages
                </button>
                <button type="button" className="st-btn ghost" onClick={() => setSure(false)}>
                  Keep it
                </button>
              </>
            ) : (
              <button type="button" className="st-btn link" onClick={() => setSure(true)} data-online-group-remove>
                Remove this group
              </button>
            )}
          </span>
        </div>
      )}
    </div>
  );
}

/** One person's teams, with Move and Add to another team */
function PersonTeams({ church, data, onChanged }: { church: MyChurch; data: Data; onChanged: () => void }) {
  const [params, setParams] = useSearchParams();
  const isAdmin = church.role !== 'member';
  const leads = (teamId: string) => !!data.teams.find((t) => t.id === teamId)?.people.some((p) => p.memberId === church.memberId && p.isLeader);
  const onAny = data.members.filter((m) => m.status !== 'left' && data.teams.some((t) => t.people.some((p) => p.memberId === m.id)));
  const choosable = (isAdmin ? data.members.filter((m) => m.status !== 'left') : onAny).sort((a, b) => a.name.localeCompare(b.name));
  const personId = params.get('person') ?? '';
  const person = data.members.find((m) => m.id === personId) ?? null;
  const moving = params.get('from') ?? '';
  const theirs = person ? data.teams.filter((t) => t.people.some((p) => p.memberId === person.id)) : [];
  const others = person ? data.teams.filter((t) => !theirs.includes(t)) : [];
  const [adding, setAdding] = useState('');
  const setP = (k: string, v: string | null) => setParams((p) => (v ? p.set(k, v) : p.delete(k), p));
  const canMoveFrom = (teamId: string) => isAdmin || (leads(teamId) && others.some((t) => leads(t.id)));
  const canAddTo = (t: Team) => isAdmin || leads(t.id);

  return (
    <div className="on-side" data-online-person-teams>
      <label className="on-field">
        Whose teams
        <select
          className="st-input"
          value={personId}
          onChange={(e) => setParams((p) => (e.target.value ? p.set('person', e.target.value) : p.delete('person'), p.delete('from'), p))}
          data-online-person-pick
        >
          <option value="">Choose someone</option>
          {choosable.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      {!person ? (
        <span className="on-hint">Choose someone to see their teams, move them to another team or add them to one more.</span>
      ) : (
        <>
          <b className="on-h2" data-online-person-name>
            {person.name}
          </b>
          <div className="on-list">
            {theirs.length === 0 && (
              <div className="on-person">
                <span />
                <span className="d">{person.name} isn’t on a team yet.</span>
              </div>
            )}
            {theirs.map((t) => {
              const me = t.people.find((p) => p.memberId === person.id)!;
              const positions = me.positions.map((id) => t.positions.find((x) => x.id === id)?.name).filter(Boolean) as string[];
              const leaving = leavingWords(me);
              return (
                <div key={t.id} className="on-person" data-online-person-team={t.name}>
                  <Sq tint="indigo" icon={Users} size="lg" />
                  <span>
                    <span className="t">
                      {t.name}
                      {me.isLeader ? ' · leader' : ''}
                    </span>
                    <span className="d">{[positions.length ? andList(positions) : 'No position yet', leaving].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="acts">
                    {!leaving && canMoveFrom(t.id) && others.length > 0 && (
                      <button type="button" className="st-btn ghost" aria-expanded={moving === t.id} onClick={() => setP('from', moving === t.id ? null : t.id)} data-online-move={t.name}>
                        Move
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
          {others.some(canAddTo) && (
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="st-input"
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
                aria-label="Add to which team"
                style={{ flex: '1 1 160px', minHeight: 40 }}
                data-online-add-other-team
              >
                <option value="">Add to another team…</option>
                {others.filter(canAddTo).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="st-btn soft"
                disabled={!adding}
                onClick={() => {
                  const t = data.teams.find((x) => x.id === adding);
                  setAdding('');
                  void addToTeam(adding, person.id).then(() => (toast.success(`${person.name} is on ${t?.name} too. Choose their positions there.`), onChanged()), say);
                }}
                data-online-add-other-team-go
              >
                Add to the team
              </button>
            </span>
          )}
          {moving && theirs.some((t) => t.id === moving) && (
            <MoveCard
              key={`${person.id}|${moving}`}
              church={church}
              person={person}
              from={data.teams.find((t) => t.id === moving)!}
              to={others.filter((t) => isAdmin || leads(t.id))}
              stays={theirs.filter((t) => t.id !== moving).map((t) => t.name)}
              events={data.events}
              onDone={() => (setP('from', null), onChanged())}
            />
          )}
        </>
      )}
    </div>
  );
}

function MoveCard({ church, person, from, to, stays, events, onDone }: { church: MyChurch; person: Member; from: Team; to: Team[]; stays: string[]; events: OnlineEvent[]; onDone: () => void }) {
  const [toTeam, setToTeam] = useState(to[0]?.id ?? '');
  const target = to.find((t) => t.id === toTeam) ?? null;
  const [position, setPosition] = useState('');
  const [handBack, setHandBack] = useState(true);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!events.length) return setPlaces([]);
    loadPlaces({ teamId: from.id, memberId: person.id, eventIds: events.map((e) => e.id) }).then(setPlaces, () => setPlaces([]));
  }, [from.id, person.id, events]);
  useEffect(() => setPosition(target?.positions[0]?.id ?? ''), [target]);
  const coming = useMemo(() => (places ? datesToCome(places, events, person.id, from.id) : []), [places, events, person.id, from.id]);
  const days = coming.map((x) => dayOf(x.event.startsAt));
  const w = target ? moveWords({ name: person.name, from, to: target, dates: days, staysOn: stays, me: church.memberId }) : null;

  const go = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const keep = !!coming.length && !handBack;
      const r = await moveToTeam({ memberId: person.id, fromTeam: from.id, toTeam: target.id, toPosition: position || null, handBack: !keep });
      toast.success(
        `${movedWords({ name: person.name, from: from.name, to: target.name, handedBack: r.handedBack.length, keepsUntil: r.keepsUntil })}${r.told === false || r.told === null ? ' The leaders see it in Voice Verses Online; they couldn’t be emailed.' : ''}`,
      );
      onDone();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="on-card" data-online-move-card>
      <span className="t">{w?.title ?? `Move ${person.name} to another team`}</span>
      <span className="on-move">
        <span className="box">
          <b>{from.name}</b>
          <span>{andList((from.people.find((p) => p.memberId === person.id)?.positions ?? []).map((id) => from.positions.find((x) => x.id === id)?.name ?? '').filter(Boolean)) || 'No position'}</span>
        </span>
        <ArrowRight aria-hidden="true" />
        <span className="box">
          <select className="st-input" value={toTeam} onChange={(e) => setToTeam(e.target.value)} aria-label="The team they move to" data-online-move-to>
            {to.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {target && target.positions.length > 0 && (
            <select className="st-input" value={position} onChange={(e) => setPosition(e.target.value)} aria-label="Their position there" data-online-move-position>
              {target.positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="">Choose later</option>
            </select>
          )}
        </span>
      </span>
      {places === null ? (
        <span className="on-hint">Looking for their {from.name} dates still to come…</span>
      ) : (
        w && (
          <div>
            <label className="on-opt">
              <input type="radio" name="on-move" checked={handBack || !w.keep} onChange={() => setHandBack(true)} data-online-move-hand-back />
              <span>
                <b>{w.handBack.t}</b>
                <span>{w.handBack.d}</span>
              </span>
            </label>
            {w.keep && (
              <label className="on-opt">
                <input type="radio" name="on-move" checked={!handBack} onChange={() => setHandBack(false)} data-online-move-keep />
                <span>
                  <b>{w.keep.t}</b>
                  <span>{w.keep.d}</span>
                </span>
              </label>
            )}
          </div>
        )
      )}
      {w && <span className="d">{w.told}</span>}
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="st-btn primary" disabled={busy || !target || places === null} onClick={() => void go()} data-online-move-go>
          {w?.button ?? 'Move'}
        </button>
        <button type="button" className="st-btn ghost" onClick={onDone}>
          Cancel
        </button>
      </span>
    </div>
  );
}
