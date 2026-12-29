'use client';

import { useContext } from 'react';
import { InboxContext, OwnerContext } from '@/lib/api';
import { Status } from '../messages/groupForms';
import RelationshipBadge from '../messages/RelationshipBadge';
import { WaitingCompany } from '../messages/RelationshipTools';
import { useRosters } from '../messages/RosterMembers';
import styles from '../messages/messages.module.css';

const STATES = { invited: 'Invited', suggested: 'Suggested', declined: 'Declined' };

function Card({ relationship, guide }) {
  const { go } = useContext(InboxContext);
  const { name, purpose, started_by, companies, conversation_id } = relationship;
  return (
    <li className="workspace-card">
      <div className={styles.pageHeader}>
        <h2>{name} <RelationshipBadge /></h2>
        <button type="button" className={styles.primaryBtn} aria-label={`Open chat ${name}`} data-guide={guide}
          onClick={() => go(`/messages?conversation=${conversation_id}`)}>Open chat</button>
      </div>
      {purpose && <p>{purpose}</p>}
      <ul className={styles.companies} aria-label="Companies">
        {companies.map((company) => (
          <li key={company.id} data-status={company.status}>
            {company.name} <small>{STATES[company.status] ?? `${company.people} in chat`}</small>
          </li>
        ))}
      </ul>
      <p>Started by {started_by}</p>
    </li>
  );
}

// What needs an answer from this owner, and all of the company's relationships. Changing one happens beside its chat.
export default function Relationships() {
  const { setCreating } = useContext(InboxContext);
  const owner = useContext(OwnerContext);
  const { rosters, error, replaceRoster } = useRosters('relationships');
  const open = (id) => setCreating({ section: 'relationship', id });

  const invitations = rosters?.filter(({ status }) => status === 'invited') ?? [];
  const joined = rosters?.filter(({ status }) => status === 'joined') ?? [];
  const suggestions = joined.filter(({ can_run }) => can_run).flatMap((relationship) => (
    relationship.companies.filter(({ status }) => status === 'suggested').map((company) => ({ relationship, company }))
  ));
  const waiting = invitations.length + suggestions.length;

  return (
    <div className={`workspace-page ${styles.overview}`}>
      <header className={styles.pageHeader}>
        <h1>Relationships</h1>
        {owner && (
          <button type="button" className={styles.primaryBtn} data-guide="new-relationship" onClick={() => open('new')}>
            New relationship
          </button>
        )}
      </header>
      {!rosters && <Status loading={!error} />}
      <Status error={error} />
      {waiting > 0 && (
        <section className="workspace-card" data-guide="waiting">
          <h2>Waiting for your answer · {waiting}</h2>
          <ul className={styles.waitingList}>
            {invitations.map(({ id, name, invited_by }) => (
              <li key={id} className={styles.waiting}>
                <span><strong>{name} <RelationshipBadge /></strong><small>{invited_by} invites your company</small></span>
                <button type="button" className={styles.primaryBtn} aria-label={`Answer: ${name}`} onClick={() => open(id)}>
                  Answer
                </button>
              </li>
            ))}
            {suggestions.map(({ relationship, company }) => (
              <WaitingCompany key={`${relationship.id}-${company.id}`} relationship={relationship} company={company}
                title={<>{company.name} for {relationship.name} <RelationshipBadge /></>} onChange={replaceRoster} />
            ))}
          </ul>
        </section>
      )}
      {rosters && !joined.length && (
        <p className="workspace-card">
          {owner ? 'Nothing here yet. Start a relationship to work with other companies in one chat.' : 'You’re not in a relationship yet.'}
        </p>
      )}
      <ul className={styles.cards}>
        {joined.map((relationship, i) => (
          <Card key={relationship.id} relationship={relationship} guide={i ? undefined : 'open-relationship'} />
        ))}
      </ul>
    </div>
  );
}
