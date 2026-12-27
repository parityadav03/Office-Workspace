'use client';

import { post, useApi } from '@/lib/api';
import { RosterForm, Status, useData } from './groupForms';

// A group of any coworkers, picked from everyone in the company.
export default function NewGroupForm(props) {
  const api = useApi();
  const { data: members, loading, error } = useData('/members/all');
  if (!members) return <Status loading={loading} error={error} />;
  return (
    <RosterForm members={members} defaultName="" defaultPurpose="" pick
      send={(details) => api('/conversations/group', post(details))} {...props} />
  );
}
