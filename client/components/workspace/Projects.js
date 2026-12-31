'use client';

import Link from 'next/link';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { createContext, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { DemoMemberContext, InboxContext } from '@/lib/api';
import { useLiveData } from '@/lib/useLiveData';
import { useRosters } from '../messages/RosterMembers';
import ProjectChats from './ProjectChats';

const ProjectsContext = createContext(null);
const PROJECT_EVENTS = ['ready', 'group.created', 'group.changed'];

// A button for each project. The solid blue one is open, or the open chat belongs to it.
function ProjectNav({ projects = [] }) {
  const openId = useParams().id;
  const chatId = useSearchParams().get('conversation');
  return (
    <nav className="project-nav" aria-labelledby="all-projects">
      <h2 id="all-projects">Projects</h2>
      {projects.map(({ id, name, chats }) => (
        <Link key={id} href={`/projects/${id}`}
          aria-current={id === openId ? 'page' : chats.some((chat) => chat.id === chatId) || undefined}>{name}</Link>
      ))}
    </nav>
  );
}

// Every page, and the projects at the right of an open one and of the chats that are opened from there. All that a
// project shows is loaded here, so the next one is there at once.
export function WithProjects({ children }) {
  const { creating, inProjects } = useContext(InboxContext);
  const memberId = useContext(DemoMemberContext);
  const pathname = usePathname();
  const needed = memberId && (inProjects || pathname.startsWith('/projects'));
  const { data: projects, error } = useLiveData(needed && '/projects', PROJECT_EVENTS);
  const companyChats = useRosters(needed && 'projects');
  const relationships = useRosters(needed && 'relationships');
  const shown = !creating && (pathname.startsWith('/projects/') || (inProjects && pathname === '/messages'));

  return (
    <ProjectsContext.Provider value={{ projects, error, companyChats, relationships }}>
      {children}
      {shown && <Suspense><ProjectNav projects={projects} /></Suspense>}
    </ProjectsContext.Provider>
  );
}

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
  const { projects, error, companyChats, relationships } = useContext(ProjectsContext);
  const project = projects?.find(({ id }) => id === projectId);

  if (project) {
    const { name, company, description, chats } = project;
    return (
      <div className="workspace-page">
        <Link className="workspace-back" href="/projects">Back to projects</Link>
        <header className="workspace-page-header">
          <h1>{name}</h1>
          <p>{company}</p>
          {description && <p>{description}</p>}
        </header>
        <h2 className="discussions-title">Discussions</h2>
        <ProjectChats projectId={projectId} chats={chats} companyChats={companyChats} relationships={relationships} />
      </div>
    );
  }

  const problem = projects ? projectId && 'Project not found' : error;
  return (
    <div className="workspace-page">
      {projectId && <Link className="workspace-back" href="/projects">Back to projects</Link>}
      <header className="workspace-page-header"><h1>{projectId ? 'Project' : 'Projects'}</h1></header>
      {!projects && !error && <p role="status">Loading projects…</p>}
      {problem && <p role="alert">{problem}</p>}
      {projects && !projectId && (projects.length ? (
        <ul className="workspace-grid project-grid">
          {projects.map(({ id, name, company, description }, i) => (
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
