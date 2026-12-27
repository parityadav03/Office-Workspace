'use client';

import Link from 'next/link';
import { useContext, useEffect, useState } from 'react';
import { DemoMemberContext, InboxContext, useApi } from '@/lib/api';
import styles from './relationships.module.css';

const projectPath = (link) => '/' + link.relationship_id + '/projects/' + link.id;
const initials = (name) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join('');
const unique = (values) => [...new Set(values)];
const groupMembers = (groups) => groups.flatMap((g) => g.memberIds);
const toggle = (ids, id) => (ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]);

function monogram(name) {
  return (
    <span className={styles.logo} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

// Each company's owner is always in its shared groups.
function People({ data, ids, onChange }) {
  const joins = (m) => m.is_owner || ids.includes(m.id);
  return (
    <fieldset className={styles.roster}>
      <legend>
        Your employees{' '}
        <span>
          {data.members.filter(joins).length} of {data.members.length} selected
        </span>
      </legend>
      <div className={styles.options}>
        {data.members.map((m) => (
          <label key={m.id}>
            <input
              type="checkbox"
              name="members"
              value={m.id}
              checked={joins(m)}
              disabled={m.is_owner}
              onChange={() => onChange(toggle(ids, m.id))}
            />
            {m.name}
            {m.is_owner && ' (owner, always included)'}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CopyRoster({ data, ids, setIds }) {
  return (
    !!data.groups.length && (
      <label className={styles.field}>
        Add members from a group
        <select
          value=""
          onChange={(e) => {
            const group = data.groups.find((g) => g.id === e.target.value);
            if (group) setIds(unique([...ids, ...group.memberIds]));
          }}
        >
          <option value="">Select a group (optional)</option>
          {data.groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
    )
  );
}

// Keep hand-picked extras when a group is removed. A member in two groups stays selected.
function Invite({ data, partner, rel, links, preferred, save, cancel }) {
  const me = useContext(DemoMemberContext);
  const options = data.groups.filter(
    (g) =>
      !links.some((l) => l.source_group_id === g.id || (g.projectId && l.local_project_id === g.projectId))
  );
  const defaults = rel ? rel.memberIds : [me];
  const [groups, setGroups] = useState(() => options.filter((g) => preferred && g.projectId === preferred));
  const [custom, setCustom] = useState(false);
  const [ids, setIds] = useState(() => unique([...defaults, ...groupMembers(groups)]));
  const [names, setNames] = useState({});
  const count = groups.length + Number(custom);
  function choose(g) {
    const removing = groups.includes(g);
    const next = removing ? groups.filter((other) => other !== g) : [...groups, g];
    const keep = new Set([...defaults, ...groupMembers(next)]);
    setIds(
      removing
        ? ids.filter((id) => !g.memberIds.includes(id) || keep.has(id))
        : unique([...ids, ...g.memberIds])
    );
    setGroups(next);
  }
  function submit(e) {
    e.preventDefault();
    const invites = groups.map((g) => ({ groupId: g.id, name: names[g.id] ?? g.name }));
    if (custom) invites.push({ name: names.custom });
    save(
      '',
      { partnerId: partner.id, memberIds: ids, groups: invites },
      rel
        ? count === 1
          ? 'Group invitation sent.'
          : 'Group invitations sent.'
        : 'Relationship invitation sent.'
    );
  }
  return (
    <form onSubmit={submit} className={styles.section}>
      <h2>{rel ? 'Add groups' : 'New relationship'}</h2>
      <p>
        {rel
          ? 'Choose a local group or start a new one.'
          : 'Connect your companies now. You can add shared groups now or later.'}
      </p>
      <fieldset className={styles.picker}>
        <legend>Groups {!rel && <span>Optional</span>}</legend>
        <div className={styles.choices}>
          {options.map((g) => (
            <label key={g.id}>
              <input type="checkbox" checked={groups.includes(g)} onChange={() => choose(g)} />
              <span>
                {g.name}
                <small>
                  {g.projectId ? 'Project' : 'Group'} · {g.memberIds.length} members
                </small>
              </span>
            </label>
          ))}
          <label>
            <input type="checkbox" checked={custom} onChange={() => setCustom(!custom)} />
            <span>
              New group<small>Without a project</small>
            </span>
          </label>
        </div>
      </fieldset>
      {[...groups, ...(custom ? [{ id: 'custom', name: '' }] : [])].map((g) => (
        <label key={g.id} className={styles.field}>
          Group name{count > 1 ? ' · ' + (g.name || 'New group') : ''}
          <input
            required
            maxLength={255}
            value={names[g.id] ?? g.name}
            placeholder="Enter a shared group name"
            onChange={(e) => setNames({ ...names, [g.id]: e.target.value })}
          />
        </label>
      ))}
      {custom && <CopyRoster data={data} ids={ids} setIds={setIds} />}
      <People data={data} ids={ids} onChange={setIds} />
      <p className={styles.help}>
        {count === 0
          ? 'Selected employees will be your default members.'
          : 'Everyone checked will join ' +
            (count > 1 ? 'each shared group' : 'the shared group') +
            ' after approval. Private messages stay in the original chats.'}
      </p>
      <div className={styles.actions}>
        <button disabled={!ids.length || (rel && !count)}>
          {rel ? (count > 1 ? 'Invite to groups' : 'Invite to group') : 'Send relationship invitation'}
        </button>
        {cancel && (
          <button type="button" className={styles.ghost} onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

// A roster can also be populated from a group without creating another invitation.
function Selection({ data, initial, projects, onSave, button, children, help }) {
  const [project, setProject] = useState('');
  const [ids, setIds] = useState(initial);
  function chooseProject(id) {
    setProject(id);
    const members = data.groups.find((g) => g.projectId === id)?.memberIds || [];
    setIds(unique([...initial, ...members]));
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(ids, project);
      }}
    >
      {projects && (
        <label className={styles.field}>
          Local project
          <select value={project} onChange={(e) => chooseProject(e.target.value)} required>
            <option value="">{projects.length ? 'Choose a local project' : 'No available projects'}</option>
            {projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <CopyRoster data={data} ids={ids} setIds={setIds} />
      <People data={data} ids={ids} onChange={setIds} />
      <p className={styles.help}>{help}</p>
      <div className={styles.actions}>
        <button disabled={!ids.length || (projects && !project)}>{button}</button>
        {children}
      </div>
    </form>
  );
}

function RosterEditor({ data, initial, path, save, group }) {
  return (
    <details>
      <summary>{group ? 'Manage group members' : 'Edit default members'}</summary>
      <Selection
        data={data}
        initial={initial}
        button="Save members"
        onSave={(memberIds) => save(path, { action: 'members', memberIds }, 'Members updated.')}
        help={
          group
            ? 'New members can read this group’s history. Removed members lose access.'
            : 'Changes apply to future invitations. Existing groups keep their members.'
        }
      />
    </details>
  );
}
function Group({ link, links, rel, data, save }) {
  const me = useContext(DemoMemberContext);
  const path = projectPath(link);
  const pending = link.status === 'pending';
  const local = link.participants.filter((m) => m.company_id === data.company);
  const theirs = link.participants.filter((m) => m.company_id !== data.company);
  const projects = link.source_name
    ? data.projects.filter((p) => !links.some((l) => l.local_project_id === p.id))
    : null;
  return (
    <article className={styles.chat}>
      <div className={styles.row}>
        <h3>{link.name}</h3>
        <span className={pending ? styles.pending : styles.connected}>
          {pending ? (link.outgoing ? 'Sent' : 'Invitation') : 'Active'}
        </span>
      </div>
      {link.purpose && <p>{link.purpose}</p>}
      {link.source_name && (
        <p>
          {link.source_name}
          {link.target_name && ' ↔ ' + link.target_name}
        </p>
      )}
      {pending ? (
        link.outgoing ? (
          <button
            className={styles.ghost}
            onClick={() => save(path, { action: 'cancel' }, 'Group invitation cancelled.')}
          >
            Cancel group invitation
          </button>
        ) : (
          <Selection
            data={data}
            projects={projects}
            initial={rel.memberIds}
            button={projects ? 'Accept and link project' : 'Accept group'}
            help={
              'Your selection will join ' +
              (link.requestedCount ?? rel.partnerCount) +
              ' employees from the other company in a new chat.'
            }
            onSave={(memberIds, projectId) =>
              save(path, { action: 'accept', memberIds, projectId }, 'Shared chat created.')
            }
          >
            <button
              type="button"
              className={styles.ghost}
              onClick={() => save(path, { action: 'reject' }, 'Group invitation declined.')}
            >
              Decline group
            </button>
          </Selection>
        )
      ) : (
        <>
          <div className={styles.participants}>
            {[local, theirs].map((side, i) => (
              <div key={i}>
                <b>
                  {i ? 'Partner' : 'Your team'} · {side.length}
                </b>
                <p>{side.map((m) => m.name).join(', ')}</p>
              </div>
            ))}
          </div>
          {local.some((m) => m.id === me) && (
            <Link href={'/messages?conversation=' + link.conversation_id}>Open group →</Link>
          )}
          <RosterEditor group data={data} path={path} initial={local.map((m) => m.id)} save={save} />
          <details>
            <summary>Group settings</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save(
                  path,
                  { action: 'rename', name: new FormData(e.currentTarget).get('name') },
                  'Group renamed.'
                );
              }}
            >
              <label className={styles.field}>
                Group name
                <input name="name" required maxLength={255} defaultValue={link.name} />
              </label>
              <div className={styles.actions}>
                <button>Rename</button>
                <button
                  type="button"
                  className={styles.ghost}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Disconnect this group for both companies? Everyone will lose access to this chat.'
                      )
                    )
                      save(
                        path,
                        { action: 'disconnect' },
                        'Group disconnected. The relationship is still active.'
                      );
                  }}
                >
                  Disconnect group
                </button>
              </div>
            </form>
          </details>
        </>
      )}
    </article>
  );
}

function status(rel) {
  if (!rel) return 'Not connected';
  if (rel.status === 3) return 'Connected';
  return rel.outgoing ? 'Invite sent' : 'Invitation received';
}

function Connection({ data, partner, rel, links, preferred, save }) {
  const me = useContext(DemoMemberContext);
  const [adding, setAdding] = useState(Boolean(preferred));
  const path = rel && '/' + rel.id;
  return (
    <section className={styles.detail}>
      <div className={styles.map}>
        <div>
          {monogram(data.companyName)}
          <strong>{data.companyName}</strong>
          <small>Your company{rel ? ' · ' + rel.memberIds.length + ' selected' : ''}</small>
        </div>
        <div className={styles.bridge}>
          <span className={!rel ? styles.muted : rel.status === 3 ? styles.connected : styles.pending}>
            {status(rel)}
          </span>
        </div>
        <div>
          {monogram(partner.name)}
          <strong>{partner.name}</strong>
          <small>{rel ? rel.partnerCount + ' selected' : 'Partner company'}</small>
        </div>
      </div>
      {!rel ? (
        <Invite data={data} partner={partner} links={links} preferred={preferred} save={save} />
      ) : rel.status === 1 ? (
        <div className={styles.section}>
          <h2>{rel.outgoing ? 'Waiting for ' + partner.name : 'Invitation from ' + partner.name}</h2>
          <p>
            {links.length
              ? 'Groups requested: ' + links.map((l) => l.name).join(', ')
              : 'Company connection only. No group has been requested.'}
          </p>
          {rel.outgoing ? (
            <button
              className={styles.ghost}
              onClick={() => save(path, { action: 'cancel' }, 'Invitation cancelled.')}
            >
              Cancel invitation
            </button>
          ) : (
            <Selection
              data={data}
              initial={[me]}
              button="Accept relationship"
              help="Choose default members for future groups. Group invitations are approved separately."
              onSave={(memberIds) => save(path, { action: 'accept', memberIds }, 'Relationship established.')}
            >
              <button
                type="button"
                className={styles.ghost}
                onClick={() => save(path, { action: 'reject' }, 'Invitation declined.')}
              >
                Decline
              </button>
            </Selection>
          )}
        </div>
      ) : (
        <>
          <div className={styles.section}>
            <div className={styles.row}>
              <h2>
                Shared groups <span>{links.length}</span>
              </h2>
              {!adding && <button onClick={() => setAdding(true)}>+ Add groups</button>}
            </div>
            <RosterEditor data={data} initial={rel.memberIds} path={path} save={save} />
            {!adding && !links.length && (
              <p>Your companies are connected. Add a group whenever you’re ready to chat.</p>
            )}
          </div>
          {adding && (
            <Invite
              data={data}
              partner={partner}
              rel={rel}
              links={links}
              preferred={preferred}
              save={save}
              cancel={() => setAdding(false)}
            />
          )}
          {links.map((link) => (
            <Group key={link.id} data={data} link={link} links={links} rel={rel} save={save} />
          ))}
        </>
      )}
    </section>
  );
}
export default function Relationships({ preferred }) {
  const api = useApi();
  const me = useContext(DemoMemberContext);
  const [data, setData] = useState(null);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [version, setVersion] = useState(0);
  const [stale, setStale] = useState(false);
  const { messagingEvents } = useContext(InboxContext);
  // Reloading by itself would clear a form that is being filled in, so this only says there is something new.
  useEffect(() => {
    const onChange = ({ detail }) => {
      if (detail.by !== me) setStale(true);
    };
    messagingEvents.addEventListener('invitation.changed', onChange);
    return () => messagingEvents.removeEventListener('invitation.changed', onChange);
  }, [me, messagingEvents]);
  useEffect(() => {
    if (!me) return;
    const controller = new AbortController();
    api('/relationships', { signal: controller.signal })
      .then((d) => {
        if (!controller.signal.aborted) setData(d);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [api, me]);
  const incoming =
    data?.relationships.find((r) => !r.outgoing && r.status === 1) ??
    data?.relationships.find((r) =>
      data.links.some((l) => l.relationship_id === r.id && !l.outgoing && l.status === 'pending')
    );
  const selected = chosen || incoming?.partner || data?.relationships[0]?.partner || data?.companies[0]?.id;
  const partner = data?.companies.find((c) => c.id === selected);
  const relationship = (id) => data.relationships.find((r) => r.partner === id);
  const rel = data && relationship(selected);
  const links = data?.links.filter((l) => l.relationship_id === rel?.id);
  async function save(path, body, message) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (body) await api('/relationships' + path, { method: 'POST', body: JSON.stringify(body) });
      const result = await api('/relationships');
      if (body) setChosen(selected);
      setData(result);
      setStale(false);
      setVersion((v) => v + 1);
      setNotice(message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div>
          <h1>Relationships</h1>
          <p>Connect companies, choose employees and share group chats.</p>
        </div>
        <button className={styles.ghost} disabled={busy} onClick={() => save('', null, 'Up to date.')}>
          ↻ Refresh
        </button>
      </header>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}
      {stale && (
        <p className={styles.notice} role="status">
          Another company changed something. Choose Refresh to see it.
        </p>
      )}
      {!data && !error && <p role="status">Loading relationships…</p>}
      {data && (
        <fieldset className={styles.layout} disabled={busy}>
          <aside>
            <h2>Companies</h2>
            {data.companies.map((c) => {
              const r = relationship(c.id);
              const pending = data.links.some(
                (l) => l.relationship_id === r?.id && !l.outgoing && l.status === 'pending'
              );
              return (
                <button
                  key={c.id}
                  aria-pressed={c.id === selected}
                  onClick={() => {
                    setChosen(c.id);
                    setNotice('');
                    setError('');
                  }}
                >
                  {monogram(c.name)}
                  <span>
                    {c.name}
                    <small>{pending ? 'Group invitation' : status(r)}</small>
                  </span>
                </button>
              );
            })}
          </aside>
          {partner && (
            <Connection
              key={selected + '-' + version}
              data={data}
              partner={partner}
              rel={rel}
              links={links}
              preferred={version === 0 ? preferred : null}
              save={save}
            />
          )}
        </fieldset>
      )}
    </div>
  );
}
