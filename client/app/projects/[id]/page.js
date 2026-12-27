import Projects from '@/components/workspace/Projects';

export default async function ProjectPage({ params }) {
  const { id } = await params;
  return <Projects projectId={id} />;
}
