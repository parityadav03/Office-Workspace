import Relationships from '@/components/workspace/Relationships';

export default async function RelationshipsPage({ searchParams }) {
  const { project } = await searchParams;
  return <Relationships key={project} preferred={project} />;
}
