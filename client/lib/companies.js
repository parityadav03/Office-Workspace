// The people of each company, by company name. The company with the ID `first` comes before the others.
export function byCompany(people, first) {
  const companies = new Map();
  for (const person of people) {
    const { company_id: id, company: name } = person;
    if (!companies.has(id)) companies.set(id, { id, name, people: [] });
    companies.get(id).people.push(person);
  }
  return [...companies.values()].sort((a, b) => (b.id === first) - (a.id === first) || a.name.localeCompare(b.name));
}
