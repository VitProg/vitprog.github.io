import type {
  CvExperience,
  CvExperienceRole,
  CvProject,
  CvEducation,
  CvCertification,
  CvLanguage,
  CvSkillGroup,
  CvContact,
} from '~/types/content';

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
export function newRole(): CvExperienceRole {
  return { id: newId('role'), title: '', start: '', end: '', description: '', achievements: [] };
}
export function newExperience(): CvExperience {
  return {
    id: newId('experience'),
    company: '',
    title: '',
    employmentType: '',
    start: '',
    end: '',
    location: '',
    domain: '',
    description: '',
    roles: [newRole()],
    technologies: [],
  };
}
export function newProject(): CvProject {
  return {
    id: newId('project'),
    title: '',
    tagline: '',
    description: '',
    technologies: [],
    links: [],
  };
}
export function newEducation(): CvEducation {
  return { id: newId('education'), institution: '', program: '', start: '', end: '', details: '' };
}
export function newCertification(): CvCertification {
  return {
    id: newId('certification'),
    name: '',
    provider: '',
    workload: '',
    issued: '',
    credentialId: '',
    verificationUrl: '',
  };
}
export function newLanguage(): CvLanguage {
  return { id: newId('language'), name: '', proficiency: '' };
}
export function newSkillGroup(): CvSkillGroup {
  return { id: newId('skill-group'), category: '', skills: [] };
}
export function newContact(): CvContact {
  return { id: newId('contact'), label: '', value: '', url: '' };
}
