'use client';

import { useContext, useState } from 'react';
import { InboxContext } from '@/lib/api';
import { useSave } from '@/lib/useSave';
import { Picker, Status, useData } from './groupForms';
import { PermissionFields } from './PermissionFields';
import styles from './messages.module.css';

// What owners can change about a relationship, beside its chat. The server lists the `actions` for each company.
// `onChange` gets the changed relationship.

const people = (count) => (count === 1 ? 'Its owner loses' : `Its ${count} people lose`);

// A button that asks once more, below it, before anything happens.
export function AskFirst({ label, name, question, confirm, busy, error, onConfirm }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className={styles.infoLink} aria-expanded={asking} aria-label={name && `${label}: ${name}`}
        onClick={() => setAsking(!asking)}>{label}</button>
      {asking && (
        <div className={styles.question} role="group" aria-label={label}>
          <p>{question}</p>
          {error && <p className={styles.errorText} role="alert">{error}</p>}
          <button type="button" className={styles.primaryBtn} disabled={busy} onClick={onConfirm}>{confirm}</button>
          <button type="button" className={styles.ghostBtn} disabled={busy} onClick={() => setAsking(false)}>Cancel</button>
        </div>
      )}
    </>
  );
}

// What a company may do, for the owner who started the relationship.
function Permissions({ relationship, company, guide, onChange }) {
  const { save, busy, error } = useSave();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState({});
  const { id, name } = company;

  // Shows the choice right away, and saves one at a time.
  function choose(change) {
    if (busy) return;
    setChosen(change);
    save(`/relationships/${relationship.id}/companies`, { companyId: id, action: 'permit', ...change }, onChange);
  }

  return (
    <>
      <button type="button" className={styles.infoLink} aria-expanded={open} aria-label={`Permissions: ${name}`}
        data-guide={guide} onClick={() => setOpen(!open)}>Permissions</button>
      {open && (
        <div className={`${styles.question} ${styles.permissions}`} role="group" aria-label={`Permissions: ${name}`}>
          <PermissionFields value={{ ...company, ...(busy && chosen) }} onChange={choose} />
          {error && <p className={styles.errorText} role="alert">{error}</p>}
        </div>
      )}
    </>
  );
}

// The buttons for a company that is in the relationship. `guide` is what the guide calls its permissions.
export function CompanyActions({ relationship, company, guide, onChange }) {
  const { save, ...state } = useSave();
  const { id, name, actions } = company;
  const act = (action) => () => save(`/relationships/${relationship.id}/companies`, { companyId: id, action }, onChange);
  return (
    <>
      {actions.includes('share') && (
        <AskFirst label="Share older messages" name={name} confirm="Share" {...state} onConfirm={act('share')}
          question={`Let ${name} read everything written before it joined, from every company? This can’t be undone.`} />
      )}
      {actions.includes('permit') && (
        <Permissions relationship={relationship} company={company} guide={guide} onChange={onChange} />
      )}
      {actions.includes('remove') && (
        <AskFirst label="Remove company" name={name} confirm="Remove" {...state} onConfirm={act('remove')}
          question={`Remove ${name}? ${people(company.people)} access to this chat.`} />
      )}
    </>
  );
}

const STATES = {
  suggested: ({ asked_by, asked_by_company }) => `Suggested by ${[asked_by, asked_by_company].filter(Boolean).join(' from ') || 'an owner'}`,
  // Says who invited it if that wasn't the company that started the relationship.
  invited: ({ asked_by, asked_by_company }, { started_by }) => (asked_by_company && asked_by_company !== started_by
    ? `Invited by ${asked_by} from ${asked_by_company}, hasn’t answered yet` : 'Invited, hasn’t answered yet'),
  declined: () => 'Declined the invitation',
};
const INVITE = { suggested: 'Invite', declined: 'Invite again' };
const WITHDRAW = { suggested: 'Decline', invited: 'Cancel invitation', declined: 'Remove from list' };

// A company that isn't in the relationship yet, with its state. `title` replaces its name in the list of all relationships.
export function WaitingCompany({ relationship, company, title, onChange }) {
  const { save, busy, error } = useSave();
  const { id, name, status, actions } = company;
  const act = (action, label) => (
    <button type="button" className={action === 'invite' ? styles.primaryBtn : styles.ghostBtn} disabled={busy}
      aria-label={`${label}: ${name}`}
      onClick={() => save(`/relationships/${relationship.id}/companies`, { companyId: id, action }, onChange)}>{label}</button>
  );
  return (
    <li className={styles.waiting}>
      <span>
        <strong>{title ?? name}</strong>
        <small>{STATES[status](company, relationship)}</small>
      </span>
      {actions.includes('invite') && act('invite', INVITE[status])}
      {actions.includes('withdraw')
        && act('withdraw', status === 'suggested' && !relationship.can_run ? 'Take back' : WITHDRAW[status])}
      {actions.includes('permit') && <Permissions relationship={relationship} company={company} onChange={onChange} />}
      {error && <p className={styles.errorText} role="alert">{error}</p>}
    </li>
  );
}

function AddCompany({ relationship, onChange }) {
  const { save, busy, error } = useSave();
  const { data, loading, error: loadError } = useData('/relationships/companies');
  const [companyId, setCompanyId] = useState('');
  if (!data) return <Status loading={loading} error={loadError} />;

  const others = data.filter(({ id }) => !relationship.companies.some((company) => company.id === id));
  if (!others.length) return <p className={styles.infoText}>Every company is already here.</p>;
  const action = relationship.can_invite ? 'invite' : 'suggest';
  return (
    <form className={styles.addCompany} onSubmit={(event) => {
      event.preventDefault();
      save(`/relationships/${relationship.id}/companies`, { companyId, action }, onChange);
    }}>
      <Picker label="Company" none="Choose…" items={others} value={companyId} onChange={setCompanyId} disabled={busy} />
      <p className={styles.infoText}>
        {relationship.can_invite
          ? 'It can read messages from the moment it joins, and older ones once an owner shares them.'
          : `${relationship.started_by} started this relationship, so its owner decides.`}
      </p>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <button type="submit" className={styles.primaryBtn} disabled={busy || !companyId}>
        {relationship.can_invite ? 'Send invitation' : 'Suggest'}
      </button>
    </form>
  );
}

// Above the members: the `companies` that aren't in it yet.
export function Waiting({ relationship, companies, onChange }) {
  return (
    <section className={styles.infoSection}>
      <h4 className={styles.infoLabel}>Waiting</h4>
      <ul className={styles.waitingList}>
        {companies.map((company) => (
          <WaitingCompany key={company.id} relationship={relationship} company={company} onChange={onChange} />
        ))}
      </ul>
    </section>
  );
}

// Below the members, for owners: adding a company.
export function InviteCompany({ relationship, onChange }) {
  const [adding, setAdding] = useState(false);
  return (
    <section className={styles.infoSection}>
      <button type="button" className={styles.infoLink} aria-expanded={adding} data-guide="add-company"
        onClick={() => setAdding(!adding)}>
        + {relationship.can_invite ? 'Invite a company' : 'Suggest a company'}
      </button>
      {adding && <AddCompany relationship={relationship} onChange={(next) => { setAdding(false); onChange(next); }} />}
    </section>
  );
}

// At the very end, for owners: closing the relationship, for the one who started it, or leaving it.
export function EndRelationship({ relationship: { id, can_run } }) {
  const { go } = useContext(InboxContext);
  const { save, ...state } = useSave();
  const end = (action) => () => save(`/relationships/${id}/${action}`, {}, () => go('/messages'));
  return (
    <section className={`${styles.infoSection} ${styles.endActions}`}>
      {can_run ? (
        <AskFirst label="Close relationship" confirm="Close" {...state} onConfirm={end('close')}
          question="Close it for every company? Nobody can open this chat any more." />
      ) : (
        <AskFirst label="Leave relationship" confirm="Leave" {...state} onConfirm={end('leave')}
          question="Leave with all your people? You lose access to this chat, and the other companies carry on." />
      )}
    </section>
  );
}

// The name and purpose, for the owner who started it.
export function EditDetails({ relationship, onDone, onChange }) {
  const { save, busy, error } = useSave();
  const [name, setName] = useState(relationship.name);
  const [purpose, setPurpose] = useState(relationship.purpose ?? '');
  return (
    <form className={styles.editDetails} aria-label="Edit relationship" onSubmit={(event) => {
      event.preventDefault();
      save(`/relationships/${relationship.id}/details`, { name, purpose }, (next) => { onChange(next); onDone(); });
    }}>
      <input className={styles.textInput} aria-label="Name" value={name} onChange={(event) => setName(event.target.value)}
        maxLength={255} required disabled={busy} />
      <textarea className={`${styles.textInput} ${styles.purposeInput}`} aria-label="Purpose" value={purpose}
        onChange={(event) => setPurpose(event.target.value)} maxLength={2000} required disabled={busy} />
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <div>
        <button type="submit" className={styles.primaryBtn} disabled={busy || !name.trim() || !purpose.trim()}>Save</button>
        <button type="button" className={styles.ghostBtn} disabled={busy} onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
