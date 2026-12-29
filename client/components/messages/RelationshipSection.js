'use client';

import { useContext, useState } from 'react';
import { DemoMemberContext } from '@/lib/api';
import { byCompany } from '@/lib/companies';
import { useSave } from '@/lib/useSave';
import { Actions, alwaysIncluded, Checklist, PEOPLE, Picker, Status, useData, youFirst } from './groupForms';
import { PermissionList } from './PermissionFields';
import RelationshipBadge from './RelationshipBadge';
import { useRosters } from './RosterMembers';
import { AddButton, Facts, madeBy, TickBar, TickList } from './TickList';
import styles from './messages.module.css';

const COMPANIES = {
  title: 'Companies', all: 'All companies', unit: 'companies', search: 'Search companies', none: 'No company matches',
};

const OUR_PEOPLE = { ...PEOPLE, title: 'Your people' };

const withStatus = ({ companies }, wanted) => companies.filter(({ status }) => status === wanted);

export function describe(relationship) {
  if (relationship.status === 'invited') return `${relationship.invited_by} invites you · Answer`;
  const joined = withStatus(relationship, 'joined');
  const people = joined.reduce((sum, company) => sum + company.people, 0);
  return `${joined.length} ${joined.length === 1 ? 'company' : 'companies'} · ${people} in chat · View details`;
}

// The owner and, with a project, its people.
function startWith(people, projects, projectId = '') {
  const team = projects.find(({ id }) => id === projectId)?.members ?? [];
  return {
    projectId,
    ids: people.filter(({ id, is_owner }) => is_owner || team.some((member) => member.id === id)).map(({ id }) => id),
  };
}

// Who joins from this company, and the project that the work belongs to, if any.
function OurSide({ people, projects, value, onChange, disabled }) {
  const me = useContext(DemoMemberContext);
  return (
    <div className={styles.side}>
      {projects.length > 0 && (
        <Picker label="Your project (optional)" none="No project" items={projects} value={value.projectId} disabled={disabled}
          onChange={(id) => onChange(id ? startWith(people, projects, id) : { ...value, projectId: '' })} />
      )}
      <Checklist members={youFirst(people, me)} ids={value.ids} onChange={(ids) => onChange({ ...value, ids })}
        disabled={disabled} locked={alwaysIncluded(people, me)} words={OUR_PEOPLE} guide="our-people" />
    </div>
  );
}

const toSend = ({ projectId, ids }) => ({ memberIds: ids, projectId: projectId || undefined });

function StartForm({ companies, people, projects, project, onOpen, onCancel }) {
  const { save, busy, error } = useSave();
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [companyIds, setCompanyIds] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [side, setSide] = useState(() => startWith(people, projects, project));

  return (
    <form className={styles.newGroup} aria-label="New relationship" onSubmit={(event) => {
      event.preventDefault();
      save('/relationships', { name, purpose, companyIds, permissions, ...toSend(side) }, onOpen);
    }}>
      <input className={styles.textInput} aria-label="Name" placeholder="Name of the project or work you share"
        value={name} onChange={(event) => setName(event.target.value)} maxLength={255} required disabled={busy} />
      <textarea className={`${styles.textInput} ${styles.purposeInput}`} aria-label="Purpose"
        placeholder="What will you do together?" value={purpose} onChange={(event) => setPurpose(event.target.value)}
        maxLength={2000} required disabled={busy} />
      <div className={styles.sides}>
        <div className={styles.side}>
          <Checklist members={companies} ids={companyIds} onChange={setCompanyIds} disabled={busy} words={COMPANIES}
            guide="companies" />
          {companyIds.length > 0 && (
            <PermissionList companies={companies.filter(({ id }) => companyIds.includes(id))} chosen={permissions}
              onChange={setPermissions} disabled={busy} />
          )}
        </div>
        <OurSide people={people} projects={projects} value={side} onChange={setSide} disabled={busy} />
      </div>
      <p className={styles.formHint}>
        Each company’s owner gets an invitation and chooses their own people. You can use the chat straight away.
      </p>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <Actions busy={busy} label={busy ? 'Starting…' : 'Start relationship'} onCancel={onCancel}
        disabled={!name.trim() || !purpose.trim() || !companyIds.length} />
    </form>
  );
}

function AnswerForm({ invitation, people, projects, onOpen, onDecline }) {
  const { save, busy, error } = useSave();
  const [side, setSide] = useState(() => startWith(people, projects));
  const { id, name, purpose, invited_by, asked_at, asked_by, older_hidden } = invitation;
  const answer = (body, done) => save(`/relationships/${id}/answer`, body, done);

  return (
    <>
      <Facts items={[
        ['Name', <>{name} <RelationshipBadge /></>],
        ['Purpose', purpose],
        ['Invited', `${madeBy(asked_at, asked_by)} from ${invited_by}`],
        ['In it now', withStatus(invitation, 'joined').map((company) => `${company.name} (${company.people})`).join(', ')],
        ['Also invited', withStatus(invitation, 'invited').filter(({ own }) => !own).map((company) => company.name).join(', ')],
        ['Older messages', older_hidden ? 'Hidden, until an owner who is in it shares them with you.' : 'You can read them all.'],
      ]} />
      <form className={styles.newGroup} aria-label="Answer invitation" onSubmit={(event) => {
        event.preventDefault();
        answer({ accept: true, ...toSend(side) }, ({ conversation_id }) => onOpen({ id: conversation_id }));
      }}>
        <OurSide people={people} projects={projects} value={side} onChange={setSide} disabled={busy} />
        {error && <p className={styles.errorText} role="alert">{error}</p>}
        <Actions busy={busy} label={busy ? 'Saving…' : 'Join'} cancel="Decline"
          onCancel={() => answer({ accept: false }, onDecline)} />
      </form>
    </>
  );
}

export function Details({ relationship }) {
  const { chat, started_by, members, partners, can_manage, can_appoint } = relationship;
  const present = [...members.filter((member) => member.in_chat), ...partners];
  return (
    <>
      <Facts items={[
        ['Name', <>{chat.name} <RelationshipBadge /></>],
        ['Purpose', chat.purpose],
        ['Started', `${madeBy(chat.created_at, chat.created_by)} from ${started_by}`],
        ...byCompany(present, members[0].company_id).map(({ name, people }) => [name, people.map((person) => person.name).join(', ')]),
        ['Invited', withStatus(relationship, 'invited').map(({ name }) => name).join(', ')],
      ]} />
      {can_manage && (
        <p className={styles.formHint}>To change {can_appoint ? 'people or companies' : 'your people'}, open the chat.</p>
      )}
    </>
  );
}

// Work shared with any number of other companies. Owners start one or answer an invitation, and everyone sees the details
// of those they are in. `start` is the one to begin with, or "new", then with one of this company's projects as `project`.
export default function RelationshipSection({ owner, start, project, onOpen }) {
  const { rosters: relationships, error, reload } = useRosters('relationships');
  const { rosters: projects, error: projectsError } = useRosters(owner ? 'projects' : null);
  const { data: people, error: peopleError } = useData(owner ? '/members/all' : null);
  const { data: companies, error: companiesError } = useData(owner ? '/relationships/companies' : null);
  const [chosen, setChosen] = useState(start);

  const problem = error || projectsError || peopleError || companiesError;
  const ready = relationships && (!owner || (projects && people && companies));
  if (!ready) return <Status loading={!problem} error={problem} />;

  const failed = problem && <p className={styles.errorText} role="alert">{problem}</p>;
  const rowsWith = (status) => relationships.filter((item) => item.status === status)
    .map((item) => ({ id: item.id, name: <>{item.name} <RelationshipBadge /></>, text: describe(item), enabled: true }));
  const joined = rowsWith('joined');
  const rows = [...rowsWith('invited'), ...joined];
  const fresh = { id: 'new', name: joined.length ? 'New relationship' : 'Start a relationship' };
  const canStart = owner && companies.length > 0;
  // Live changes can take the chosen one away, such as an invitation that is withdrawn.
  const row = [...rows, ...(canStart ? [fresh] : [])].find(({ id }) => id === chosen);
  if (!row) {
    return (
      <>
        {failed}
        {rows.length > 0 && <TickList label="Your relationships" rows={rows} onPick={setChosen} />}
        {owner && (
          <AddButton label={fresh.name} hint={canStart ? '' : 'No other company yet'}
            start={canStart ? () => setChosen(fresh.id) : undefined} />
        )}
        {!owner && (
          <p className={styles.formHint}>
            {!rows.length && 'You’re not in a relationship yet. '}Only your company owner can start one.
          </p>
        )}
      </>
    );
  }

  const back = () => setChosen(null);
  const picked = relationships.find(({ id }) => id === chosen);
  return (
    <>
      <TickBar name={row.name} onUntick={back}>
        {picked?.in_chat && (
          <button type="button" className={styles.primaryBtn}
            onClick={() => onOpen({ id: picked.conversation_id })}>Open chat</button>
        )}
      </TickBar>
      {failed}
      {!picked && (
        <StartForm companies={companies} people={people} projects={projects} project={project} onOpen={onOpen} onCancel={back} />
      )}
      {picked?.status === 'invited' && (
        <AnswerForm key={picked.id} invitation={picked} people={people} projects={projects} onOpen={onOpen}
          onDecline={() => { reload(); back(); }} />
      )}
      {picked?.status === 'joined' && <Details relationship={picked} />}
    </>
  );
}
