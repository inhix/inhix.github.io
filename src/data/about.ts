/** Shared by the About me page and the XP home page. Placeholder content. */
export interface Entry {
  label: string;
  what: string;
  detail?: string;
}

export const bio =
  "Placeholder: a short bio. Who you are, what you do, and the kind of work you're looking for.";

/** Newest first. The home page shows the first two. */
export const experience: Entry[] = [
  { label: 'Year – now', what: 'Role, company', detail: 'What you did there and what came of it.' },
  { label: 'Year – year', what: 'Role, company', detail: 'What you did there and what came of it.' },
];

export const education: Entry[] = [{ label: 'Year – year', what: 'Degree, school' }];

export const details: Entry[] = [
  { label: 'Based in', what: 'City' },
  { label: 'Skills', what: 'Skill, skill, skill' },
  { label: 'Languages', what: 'Language, language' },
  { label: 'Contact', what: 'Email address' },
];
