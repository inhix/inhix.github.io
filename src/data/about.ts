import about from './about.json';

/** About me, as about.json has it. The admin page edits that, and leaves out empty lists. */
export interface Entry {
  label: string;
  what: string;
  detail?: string;
}

interface About {
  /** The sentence under the greeting on the home page */
  tagline: string;
  bio: string;
  /** Newest first. The home page shows the first two. */
  experience?: Entry[];
  education?: Entry[];
  details?: Entry[];
}

export const { tagline, bio, experience = [], education = [], details = [] }: About = about;
