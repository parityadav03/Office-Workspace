import styles from './messages.module.css';

// What a company may do in a relationship. The owner who started it chooses, in the form or later beside the chat.
const FILES = { none: 'No files', own: 'Own files', all: 'All files' };
const STANDARD = { can_invite: false, can_delete_files: 'own' }; // Until something else is chosen, as on the server.

// The choices for one company. `onChange` gets the one that was changed.
export function PermissionFields({ value, onChange }) {
  return (
    <>
      <label className={styles.permission}>
        <input type="checkbox" checked={value.can_invite} onChange={(event) => onChange({ can_invite: event.target.checked })} />
        Add companies directly
      </label>
      <label className={styles.permission}>
        Can delete
        <select className={styles.textInput} value={value.can_delete_files}
          onChange={(event) => onChange({ can_delete_files: event.target.value })}>
          {Object.entries(FILES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
    </>
  );
}

// The choices for each of the `companies` that will be invited. `chosen` keeps them by the company's ID.
export function PermissionList({ companies, chosen, onChange, disabled }) {
  return (
    <fieldset className={styles.checklist} disabled={disabled}>
      <legend>Permissions</legend>
      <p className={styles.formHint}>Without “Add companies directly”, a company can only suggest others to you.</p>
      {companies.map(({ id, name }) => {
        const value = { ...STANDARD, ...chosen[id] };
        return (
          <div key={id} className={styles.permissionRow} role="group" aria-label={`Permissions: ${name}`}>
            <strong>{name}</strong>
            <PermissionFields value={value} onChange={(change) => onChange({ ...chosen, [id]: { ...value, ...change } })} />
          </div>
        );
      })}
    </fieldset>
  );
}
