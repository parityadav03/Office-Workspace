'use client';

import Link from 'next/link';
import { useContext, useEffect, useState } from 'react';
import { DemoMemberContext, InboxContext, OwnerContext, useApi } from '@/lib/api';
import { describeRoster, useRosters } from '../messages/RosterMembers';

const chatPath = (id) => `/messages?conversation=${encodeURIComponent(id)}`;

// The project's own chat, or a way to start it. Nothing for someone who is only in a relationship it belongs to.
function ProjectChat({ projectId }) {
  const { setCreating } = useContext(InboxContext);
  const { rosters, error } = useRosters('projects');
  const project = rosters?.find(({ id }) => id === projectId);

  if (!project) return error ? <p role="alert">{error}</p> : null;
  if (project.in_chat) {
    return (
      <Link className="workspace-action" href={chatPath(project.conversation_id)}>
        {project.chat.name || project.name}
      </Link>
    );
  }
  if (project.has_chat) return <p>You’re not in this project’s chat.</p>;
  const { text, enabled } = describeRoster(project, 'project');
  if (!enabled) return <p>{text}.</p>;
  return (
    <>
      <p>This project has no chat yet.</p>
      <button type="button" className="workspace-action"
        onClick={() => setCreating({ section: 'project', id: projectId })}>Create chat</button>
    </>
  );
}

export default function Projects({ projectId }) {
  const api = useApi();
  const owner = useContext(OwnerContext);
  const { setCreating } = useContext(InboxContext);
  const memberId = useContext(DemoMemberContext);
  const [result, setResult] = useState(null);
  const path = projectId ? `/projects/${encodeURIComponent(projectId)}` : '/projects';
  const current = result?.path === path ? result : null;

  useEffect(() => {
    if (!memberId) return;
    const controller = new AbortController();
    api(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ path, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ path, error: error.message });
      });
    return () => controller.abort();
  }, [api, memberId, path]);

  if (projectId && current?.data) {
    const { name, company, description, chats } = current.data;
    return (
      <div className="workspace-page">
        <Link className="workspace-back" href="/projects">Back to projects</Link>
        <header className="workspace-page-header">
          <h1>{name}</h1>
          <p>{company}</p>
          {description && <p>{description}</p>}
        </header>
        <section className="workspace-card" aria-labelledby="project-discussions">
          <h2 id="project-discussions">Discussions</h2>
          <ProjectChat projectId={projectId} />
          {chats.filter(chat => chat.relationship).map(chat => (
            <Link className="workspace-action" key={chat.id} href={chatPath(chat.id)}>
              {chat.name || name} <span className="relationship-badge">Relationship</span>
            </Link>
          ))}
          {owner && (
            <p>
              <button type="button" className="workspace-action"
                onClick={() => setCreating({ section: 'relationship', id: 'new', project: projectId })}>
                Start a relationship
              </button>
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="workspace-page">
      {projectId && <Link className="workspace-back" href="/projects">Back to projects</Link>}
      <header className="workspace-page-header"><h1>{projectId ? 'Project' : 'Projects'}</h1></header>
      {!current && <p role="status">Loading projects…</p>}
      {current?.error && <p role="alert">{current.error}</p>}
      {Array.isArray(current?.data) && (current.data.length ? (
        <ul className="workspace-grid project-grid">
          {current.data.map(({ id, name, company, description }) => (
            <li className="workspace-card" key={id}>
              <h2><Link href={`/projects/${id}`}>{name}</Link></h2>
              <p>{company}</p>
              {description && <p>{description}</p>}
            </li>
          ))}
        </ul>
      ) : <p>No projects available.</p>)}
    </div>
  );
}
