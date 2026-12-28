// The left panel's sections. Every chat belongs to exactly one.
export const SECTIONS = [
  { key: 'coworkers', label: 'Coworkers', icon: 'person', hint: 'One-to-one chats and groups with coworkers' },
  { key: 'teams', label: 'Teams', icon: 'groups', hint: 'One chat for each of your teams' },
  { key: 'projects', label: 'Projects', icon: 'folder', hint: 'One chat for each of your projects' },
  { key: 'relationships', label: 'Relationships', icon: 'link', hint: 'Work shared with other companies' },
];

export function sectionOf({ type, team, relationship }) {
  if (type === 'project_team') return 'projects';
  if (relationship) return 'relationships';
  return team ? 'teams' : 'coworkers';
}
