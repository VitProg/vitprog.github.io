import type { CvExperience, CvExperienceRole, CvLocaleProjection } from '../../app/types/content';
import { cvPdfContacts } from './cv-pdf';

const primary = /^(Fundraise Up|KIVORK|Leroy Merlin)$/i;
function selected(job: CvExperience, role: CvExperienceRole, limit: number): string[] {
  const patterns = /Fundraise/i.test(job.company)
    ? /Feature Lead|P2P/i.test(role.title)
      ? [
          /10\+|10.*P2P|10.*функц/i,
          /NestJS/i,
          /Temporal/i,
          /Claude.*Skills|Skills.*Claude/i,
          /Vue/i,
          /Personal Event/i,
        ]
      : [
          /Checkout Modal/i,
          /DAF|donor.advised/i,
          /SDK/i,
          /Rsbuild/i,
          /standalone|independiente/i,
          /52/i,
          /SLO/i,
        ]
    : /KIVORK/i.test(job.company)
      ? [
          /6.*engineer|6.*инженер|6.*ingenier/i,
          /30\+/i,
          /25\s*%/i,
          /UI.?kit/i,
          /MobX/i,
          /CI\/CD/i,
          /Rsbuild/i,
        ]
      : /team lead/i.test(role.title)
        ? [/9.*engineer|9.*инженер|9.*ingenier/i, /3.*(?:senior|инженер|ingenier)/i, /SSR/i]
        : [
            /microfrontend|микрофронтенд/i,
            /50\s*%/i,
            /UI.?kit/i,
            /Lighthouse/i,
            /80\s*%/i,
            /Node/i,
          ];
  const indexes = new Set<number>();
  for (const pattern of patterns) {
    const index = role.achievements.findIndex((value) => pattern.test(value));
    if (index >= 0) {
      indexes.add(index);
    }
    if (indexes.size >= limit) {
      break;
    }
  }
  for (let index = 0; indexes.size < Math.min(limit, role.achievements.length); index++) {
    indexes.add(index);
  }
  return [...indexes]
    .sort((a, b) => a - b)
    .map((index) => {
      const value = role.achievements[index]!;
      if (/Temporal/i.test(value)) {
        const validationIndex = role.achievements.findIndex((item) => /10.*2[.,]5/.test(item));
        if (validationIndex >= 0 && !indexes.has(validationIndex)) {
          return `${value} ${role.achievements[validationIndex]}`;
        }
      }
      return value;
    });
}

export type Ratios = readonly [number, number, number];
export const ratioSteps: Ratios[] = Array.from(
  { length: 16 },
  (_, step) => [0.9, Math.max(0, 0.75 - step * 0.05), Math.max(0, 0.6 - step * 0.1)] as const,
);
function limitFor(job: CvExperience, role: CvExperienceRole, ratios: Ratios): number {
  const ratio = /Fundraise/i.test(job.company)
    ? ratios[0]
    : /KIVORK/i.test(job.company)
      ? ratios[1]
      : ratios[2];
  return role.achievements.length
    ? Math.max(1, Math.ceil(role.achievements.length * ratio - 1e-9))
    : 0;
}

function sentence(value: string): string {
  return value.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? value;
}

export type EarlierExperience = Pick<CvExperience, 'company' | 'title' | 'start' | 'end'>;
export interface ShortCvContent {
  cv: CvLocaleProjection;
  earlierExperience: EarlierExperience[];
}

export function buildShortCvContent(cv: CvLocaleProjection, ratios: Ratios): ShortCvContent {
  return {
    cv: {
      ...cv,
      headline: undefined,
      headerLines: cv.headerLines.slice(0, 1).map((line) => line.split(' · ')[0] ?? ''),
      contacts: cvPdfContacts(cv),
      experience: cv.experience
        .filter((job) => primary.test(job.company))
        .map((job) => {
          const roles = job.roles.length
            ? job.roles
            : [
                {
                  id: job.id,
                  title: job.title,
                  start: job.start,
                  end: job.end,
                  description: job.description,
                  achievements: [],
                },
              ];
          return {
            ...job,
            logoAssetId: undefined,
            materials: [],
            technologies: [],
            description: '',
            employmentType: '',
            location: '',
            domain: '',
            roles: roles.map((role) => ({
              ...role,
              materials: [],
              description: /KIVORK/i.test(job.company)
                ? role.description
                    .split('\n\n')
                    .slice(1)
                    .filter((paragraph) => !/^(Products|Продукты|Productos):/i.test(paragraph))
                    .join('\n\n')
                : role.description,
              achievements: selected(job, role, limitFor(job, role, ratios)),
            })),
          };
        }),
      projects: cv.projects.map((project) => ({
        ...project,
        tagline: '',
        description: sentence(project.description),
        technologies: [],
        links: [],
      })),
      topSkills: [],
      skillGroups: cv.skillGroups
        .filter((group) =>
          /full.stack|full stack|architecture|архитектур|arquitect|^delivery|^постав|^entrega|ai.assist|ии|ia/i.test(
            group.category,
          ),
        )
        .slice(0, 4)
        .map((group) => ({ ...group, skills: group.skills.slice(0, 12) })),
      education: cv.education.map((item) => ({ ...item, details: '' })),
      certifications: cv.certifications.map((item) => ({
        ...item,
        imageAssetId: undefined,
        workload: '',
        credentialId: '',
        verificationUrl: '',
        issued: item.issued.match(/\d{4}/)?.[0] ?? '',
      })),
    },
    earlierExperience: cv.experience
      .filter((job) => !primary.test(job.company))
      .map((job) => ({
        company: job.company,
        title: job.title,
        start: job.start.match(/\d{4}/)?.[0] ?? job.start,
        end: job.end.match(/\d{4}/)?.[0] ?? job.end,
      })),
  };
}
