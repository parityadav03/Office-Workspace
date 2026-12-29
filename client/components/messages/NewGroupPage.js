'use client';

import { useState } from 'react';
import NewGroupForm from './NewGroupForm';
import RelationshipSection from './RelationshipSection';
import RosterSection from './RosterSection';
import { IconChevronDown } from './icons';
import styles from './messages.module.css';

const SECTIONS = [
  { key: 'coworkers', label: 'Coworkers', hint: 'Pick the people yourself' },
  { key: 'team', label: 'Team', hint: 'Open or create a team chat' },
  { key: 'project', label: 'Project', hint: 'Open or create a project chat' },
  { key: 'relationship', label: 'Relationship', hint: 'Work with other companies' },
];

// Fills the message area. The options stay in a row and the chosen one expands below them.
// `start` may name the option, and the team, project or relationship in it, to begin with.
export default function NewGroupPage({ start, owner, onClose, onCreated }) {
  const [section, setSection] = useState(start.section ?? null);
  const [roster, setRoster] = useState(start.id ?? null);

  function toggle(key) {
    setSection(section === key ? null : key);
    setRoster(null);
  }

  return (
    <div className={`workspace-page ${styles.newGroupPage}`}>
      <header className={styles.pageHeader}>
        <h1>New group</h1>
        <button type="button" className={styles.ghostBtn} onClick={onClose}>Close</button>
      </header>
      <div className={styles.options} data-guide={section ? undefined : 'options'}>
        {SECTIONS.map(({ key, label, hint }) => (
          <button type="button" key={key} className={styles.optionToggle} aria-expanded={section === key}
            aria-controls="new-group-panel" onClick={() => toggle(key)}>
            <span>{label}<small>{hint}</small></span>
            <IconChevronDown size={18} />
          </button>
        ))}
      </div>
      <section id="new-group-panel" className={`workspace-card ${styles.optionBody}`} hidden={!section} data-guide="panel"
        aria-label={SECTIONS.find((item) => item.key === section)?.label}>
        {section === 'coworkers' && <NewGroupForm onCreated={onCreated} onCancel={onClose} />}
        {section === 'team' && <RosterSection kind="teams" start={roster} onOpen={onCreated} />}
        {section === 'project' && <RosterSection kind="projects" start={roster} onOpen={onCreated} />}
        {section === 'relationship' && (
          <RelationshipSection owner={owner} start={roster} project={start.project} onOpen={onCreated} />
        )}
      </section>
    </div>
  );
}
