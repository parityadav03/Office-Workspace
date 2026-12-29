// Follows the name of a relationship wherever that is shown. `short` is for narrow places.
export default function RelationshipBadge({ short }) {
  if (short) return <span className="relationship-badge" title="Relationship" aria-label="Relationship">R</span>;
  return <span className="relationship-badge">Relationship</span>;
}
