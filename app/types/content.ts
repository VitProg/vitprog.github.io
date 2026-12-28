export type Locale = 'en' | 'ru' | 'es';

export interface CvContact {
  id: string;
  label: string;
  value: string;
  url?: string;
}

export interface CvExperienceMaterial {
  id: string;
  assetId: string;
  title: string;
  caption: string;
  url: string;
}

export interface CvExperienceRole {
  materials?: CvExperienceMaterial[];
  id: string;
  title: string;
  start: string;
  end: string;
  description: string;
  achievements: string[];
}

export interface CvExperience {
  logoAssetId?: string;
  materials?: CvExperienceMaterial[];
  id: string;
  company: string;
  title: string;
  employmentType: string;
  start: string;
  end: string;
  location: string;
  domain: string;
  description: string;
  roles: CvExperienceRole[];
  technologies: string[];
}

export interface CvEducation {
  id: string;
  institution: string;
  program: string;
  start: string;
  end: string;
  details: string;
}

export interface CvCertification {
  imageAssetId?: string;
  id: string;
  name: string;
  provider: string;
  workload: string;
  issued: string;
  credentialId: string;
  verificationUrl: string;
}

export interface CvLanguage {
  id: string;
  name: string;
  proficiency: string;
}

export interface CvSkillGroup {
  id: string;
  category: string;
  skills: string[];
}

export interface CvProject {
  id: string;
  title: string;
  tagline: string;
  description: string;
  technologies: string[];
  links: Array<{ label: string; url: string }>;
}

export interface CvLocaleProjection {
  schemaVersion: 2;
  locale: Locale;
  name: string;
  role: string;
  headline?: string;
  headerLines: string[];
  contacts: CvContact[];
  about: string[];
  experience: CvExperience[];
  projects: CvProject[];
  education: CvEducation[];
  certifications: CvCertification[];
  languages: CvLanguage[];
  topSkills: string[];
  skillGroups: CvSkillGroup[];
}

export type CvDocument = {
  schemaVersion: 2;
  locales: Record<Locale, Omit<CvLocaleProjection, 'locale' | 'schemaVersion'>>;
};

export type PortfolioBlock =
  | {
      id: string;
      type: 'hero';
      title: string;
      summary: string;
      role?: string;
      assetId?: string;
      alt?: string;
    }
  | { id: string; type: 'richText'; heading?: string; text: string }
  | {
      id: string;
      type: 'gallery';
      heading?: string;
      images: Array<{ assetId: string; alt: string; caption?: string }>;
    }
  | {
      id: string;
      type: 'featureList';
      heading?: string;
      items: Array<{ title: string; description?: string }>;
    }
  | {
      id: string;
      type: 'steps';
      heading?: string;
      items: Array<{ title: string; description?: string }>;
    }
  | { id: string; type: 'quote'; text: string; attribution?: string }
  | {
      id: string;
      type: 'metrics';
      heading?: string;
      items: Array<{ value: string; label: string; detail?: string }>;
    }
  | {
      id: string;
      type: 'callToAction';
      heading: string;
      text: string;
      linkLabel: string;
      url: string;
    };

export interface PortfolioLocaleContent {
  title: string;
  description: string;
  role: string;
  blocks: PortfolioBlock[];
}

export interface PortfolioPage {
  schemaVersion: 1;
  id: string;
  slug: string;
  locales: Record<Locale, PortfolioLocaleContent | null>;
  published: boolean;
  sortOrder: number;
  canonicalSlug: string;
}

export interface PortfolioPageSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  role: string;
  sortOrder: number;
  updatedAt: string;
  revision: number;
  published: boolean;
  locales: Locale[];
}

export interface Recommendation {
  avatarAssetId?: string;
  authorProfileUrl?: string;
  relationship?: string;
  id: string;
  authorName: string;
  authorRole: string | null;
  text: string;
  locale: Locale;
  linkedinUrl: string;
  date: string | null;
  visible: boolean;
  sortOrder: number;
  updatedAt: string;
  revision: number;
}
