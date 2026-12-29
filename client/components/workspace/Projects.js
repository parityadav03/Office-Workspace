'use client';

import Link from 'next/link';
import { useContext, useEffect, useRef, useState } from 'react';
import { DemoMemberContext, useApi } from '@/lib/api';
import ProjectChats from './ProjectChats';

// Three lines at most. A longer text gets a button that shows all of it.
function Description({ text }) {
  const box = useRef(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) return;
    const observer = new ResizeObserver(([{ target }]) => setLong(target.scrollHeight > target.clientHeight + 1));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [open, text]);

  return (
    <>
      <p ref={box} className="project-text" data-open={open}>{text}</p>
      {long && (
        <button type="button" className="read-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </>
  );
}

export default function Projects({ projectId }) {
  const api = useApi();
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
        <h2 className="discussions-title">Discussions</h2>
        <ProjectChats projectId={projectId} chats={chats} />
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
          {current.data.map(({ id, name, company, description }, i) => (
            <li className="workspace-card" key={id} data-guide={i ? undefined : 'project'}>
              <h2><Link href={`/projects/${id}`}>{name}</Link></h2>
              <p>{company}</p>
              {description && <Description text={description} />}
            </li>
          ))}
        </ul>
      ) : <p data-guide="no-project">No projects available.</p>)}
    </div>
  );
}
