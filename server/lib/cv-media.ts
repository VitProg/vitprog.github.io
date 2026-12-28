import type { CvExperience, CvExperienceMaterial } from '../../app/types/content';

const assetPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function asset(value: unknown): string {
  if (typeof value !== 'string' || (value && !assetPattern.test(value))) {
    throw new Error('Invalid experience image ID.');
  }
  return value;
}
function materials(value: unknown): CvExperienceMaterial[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.length > 20) {
    throw new Error('Use up to 20 materials per company or role.');
  }
  const ids = new Set<string>();
  return value.map((item) => {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid experience material.');
    }
    for (const key of ['id', 'title', 'caption', 'url']) {
      if (
        typeof item[key] !== 'string' ||
        item[key].length > 2000 ||
        /<\/?[a-z][^>]*>/i.test(item[key])
      ) {
        throw new Error('Invalid material text.');
      }
    }
    if (!item.id || !item.title.trim() || ids.has(item.id)) {
      throw new Error('Each material needs a unique ID and title.');
    }
    ids.add(item.id);
    if (item.url.includes('\\')) {
      throw new Error('Invalid material link.');
    }
    if (item.url && !/^\/(?!\/)/.test(item.url)) {
      const url = new URL(item.url);
      if (!['https:', 'http:'].includes(url.protocol)) {
        throw new Error('Use a relative, HTTPS or HTTP material link.');
      }
    }
    return {
      id: item.id,
      title: item.title.trim(),
      caption: item.caption,
      url: item.url,
      assetId: asset(item.assetId),
    };
  });
}
export function normalizeExperienceMedia(target: CvExperience[], raw: unknown): void {
  if (!Array.isArray(raw) || target.length !== raw.length) {
    throw new Error('Invalid experience media.');
  }
  target.forEach((job, i) => {
    const source = raw[i];
    if (!source || typeof source !== 'object') {
      throw new Error('Invalid company media.');
    }
    if (!Array.isArray(source.roles) || source.roles.length !== job.roles.length) {
      throw new Error('Experience media role count does not match.');
    }
    if (source.logoAssetId !== undefined) {
      job.logoAssetId = asset(source.logoAssetId);
    }
    if (source.materials !== undefined) {
      job.materials = materials(source.materials);
    }
    job.roles.forEach((role, j) => {
      const value = source.roles?.[j]?.materials;
      if (value !== undefined) {
        role.materials = materials(value);
      }
    });
  });
}
export function validateExperienceMedia(experience: CvExperience[]): void {
  // Validate a copy so reading stored content does not rewrite it.
  normalizeExperienceMedia(structuredClone(experience), experience);
}
export function serializeExperienceMedia(experience: CvExperience[]): string {
  const entries = experience.map((job) => ({
    logoAssetId: job.logoAssetId,
    materials: job.materials,
    roles: job.roles.map((role) => ({ materials: role.materials })),
  }));
  if (
    !experience.some(
      (job) =>
        job.logoAssetId ||
        job.materials?.length ||
        job.roles.some((role) => role.materials?.length),
    )
  ) {
    return '';
  }
  return `<!-- cv-experience-media: ${Buffer.from(JSON.stringify(entries)).toString('base64')} -->`;
}
export function readExperienceMedia(experience: CvExperience[], encoded: string): void {
  normalizeExperienceMedia(experience, JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')));
}
export function experienceAssetIds(experience: CvExperience[]): string[] {
  return experience
    .flatMap((job) => [
      job.logoAssetId ?? '',
      ...(job.materials ?? []).map((item) => item.assetId),
      ...job.roles.flatMap((role) => (role.materials ?? []).map((item) => item.assetId)),
    ])
    .filter(Boolean);
}

export { asset as validateCvAssetId };
