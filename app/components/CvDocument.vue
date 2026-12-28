<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';

const props = withDefaults(defineProps<{ cv: CvLocaleProjection; preview?: boolean }>(), {
  preview: false,
});

useResponseHeader('Cache-Control').value = props.preview ? 'no-store' : 'no-cache';

const intro = computed(() => props.cv.about[0] ?? '');
const remainingAbout = computed(() => props.cv.about.slice(1));
const email = computed(() =>
  props.cv.contacts.find((contact) => /email|почта|correo/i.test(contact.label)),
);
const labels = computed(() => {
  if (props.cv.locale === 'ru') {
    return {
      about: 'О себе',
      experience: 'Опыт',
      projects: 'Избранные проекты',
      education: 'Образование',
      certifications: 'Обучение и сертификаты',
      languages: 'Языки',
      skills: 'Навыки',
      contact: 'Контакты',
      openPdf: 'Открыть PDF',
      getInTouch: 'Написать',
      technologies: 'Технологии',
    };
  }
  if (props.cv.locale === 'es') {
    return {
      about: 'Sobre mí',
      experience: 'Experiencia',
      projects: 'Proyectos destacados',
      education: 'Formación académica',
      certifications: 'Formación y certificaciones',
      languages: 'Idiomas',
      skills: 'Competencias',
      contact: 'Contacto',
      openPdf: 'Abrir PDF',
      getInTouch: 'Escribir',
      technologies: 'Tecnologías',
    };
  }
  return {
    about: 'About',
    experience: 'Experience',
    projects: 'Selected Projects',
    education: 'Education',
    certifications: 'Licenses & Certifications',
    languages: 'Languages',
    skills: 'Skills',
    contact: 'Contact',
    openPdf: 'Open PDF',
    getInTouch: 'Get in touch',
    technologies: 'Technologies',
  };
});

function experienceMeta(job: CvLocaleProjection['experience'][number]) {
  return [
    job.employmentType,
    [job.start, job.end].filter(Boolean).join(' – '),
    job.location,
    job.domain,
  ]
    .filter(Boolean)
    .join(' · ');
}

function roleIsCompanyTitle(
  job: CvLocaleProjection['experience'][number],
  role: CvLocaleProjection['experience'][number]['roles'][number],
) {
  return (
    job.roles.length === 1 &&
    role.title === job.title &&
    role.start === job.start &&
    role.end === job.end
  );
}

function projectLinkLabel(link: { label: string; url: string }) {
  return link.label || link.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
</script>

<template>
  <main id="main" class="cv-document">
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-copy">
          <div class="eyebrow">
            <span class="status" />{{ cv.headerLines[0] || 'Product engineering' }}
          </div>
          <h1>{{ cv.name }}</h1>
          <p class="role">{{ cv.role }}</p>
          <p v-if="cv.headline" class="tag">{{ cv.headline }}</p>
          <p v-if="intro" class="intro">{{ intro }}</p>
          <p v-if="cv.headerLines.length > 1" class="tag">
            {{ cv.headerLines.slice(1).join(' · ') }}
          </p>
          <div class="actions">
            <a
              v-if="!preview"
              class="secondary"
              :href="`/cv/${cv.locale}.pdf`"
              target="_blank"
              rel="noopener noreferrer"
              >{{ labels.openPdf }}</a
            >
            <a
              v-if="!preview"
              class="secondary"
              :href="`/cv/${cv.locale}-short.pdf`"
              target="_blank"
              rel="noopener noreferrer"
              >{{
                cv.locale === 'ru'
                  ? 'Краткое CV / ATS'
                  : cv.locale === 'es'
                    ? 'CV breve / ATS'
                    : 'Short CV / ATS'
              }}</a
            >
            <a v-if="email" class="primary" :href="email.url || `mailto:${email.value}`">
              {{ labels.getInTouch }} <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
        <div class="portrait-wrap">
          <img
            class="portrait"
            src="/assets/portrait.jpg"
            :alt="cv.name"
            width="238"
            height="238"
            fetchpriority="high"
          />
        </div>
      </div>
    </section>

    <div class="content">
      <section v-if="remainingAbout.length" id="about" class="about reveal">
        <div class="section-title">
          <span class="section-dot" aria-hidden="true" />
          <h2>{{ labels.about }}</h2>
        </div>
        <p v-for="(paragraph, index) in remainingAbout" :key="index">{{ paragraph }}</p>
      </section>

      <section id="experience" class="experience reveal">
        <div class="section-title">
          <span class="section-dot" aria-hidden="true" />
          <h2>{{ labels.experience }}</h2>
        </div>
        <div class="timeline">
          <article v-for="job in cv.experience" :key="job.id" class="job reveal">
            <header class="job-heading">
              <div class="company-heading">
                <img
                  v-if="job.logoAssetId"
                  class="company-logo"
                  :src="`/cv-assets/${job.logoAssetId}`"
                  :alt="job.company"
                  width="56"
                  height="56"
                  loading="lazy"
                />
                <div>
                  <h3>{{ job.company }}</h3>
                  <p v-if="job.title" class="job-title">{{ job.title }}</p>
                </div>
              </div>
              <p v-if="experienceMeta(job)" class="job-meta">{{ experienceMeta(job) }}</p>
            </header>
            <p v-if="job.description">{{ job.description }}</p>
            <section
              v-for="role in job.roles"
              :key="role.id"
              class="job-role"
              :class="{ 'job-role--base': roleIsCompanyTitle(job, role) }"
            >
              <h4 v-if="!roleIsCompanyTitle(job, role)">{{ role.title }}</h4>
              <p v-if="!roleIsCompanyTitle(job, role) && (role.start || role.end)" class="job-meta">
                {{ [role.start, role.end].filter(Boolean).join(' – ') }}
              </p>
              <p v-if="role.description">{{ role.description }}</p>
              <ul v-if="role.achievements.length">
                <li v-for="(achievement, index) in role.achievements" :key="index">
                  {{ achievement }}
                </li>
              </ul>
              <CvExperienceMaterials :items="role.materials" />
            </section>
            <CvExperienceMaterials :items="job.materials" />
            <p v-if="job.technologies.length" class="technology-line">
              <strong>{{ labels.technologies }}:</strong> {{ job.technologies.join(', ') }}
            </p>
          </article>
        </div>
      </section>

      <section v-if="cv.projects.length" id="projects" class="projects-section reveal">
        <div class="section-title">
          <span class="section-dot" aria-hidden="true" />
          <h2>{{ labels.projects }}</h2>
        </div>
        <div class="projects">
          <article v-for="project in cv.projects" :key="project.id" class="project reveal">
            <p v-if="project.tagline" class="project-index">{{ project.tagline }}</p>
            <h3>{{ project.title }}</h3>
            <p v-if="project.description">{{ project.description }}</p>
            <p v-if="project.technologies.length" class="technology-line">
              <strong>{{ labels.technologies }}:</strong> {{ project.technologies.join(', ') }}
            </p>
            <ul v-if="project.links.length" class="project-links">
              <li v-for="(link, index) in project.links" :key="`${link.url}-${index}`">
                <a :href="link.url" target="_blank" rel="noopener noreferrer"
                  >{{ projectLinkLabel(link) }} ↗</a
                >
              </li>
            </ul>
          </article>
        </div>
      </section>

      <div class="details education-languages">
        <section v-if="cv.education.length" id="education" class="detail-card reveal">
          <h2>{{ labels.education }}</h2>
          <article v-for="item in cv.education" :key="item.id" class="detail-entry">
            <h3>{{ item.institution }}</h3>
            <p v-if="item.program">{{ item.program }}</p>
            <p v-if="item.start || item.end" class="job-meta">
              {{ [item.start, item.end].filter(Boolean).join(' – ') }}
            </p>
            <p v-if="item.details">{{ item.details }}</p>
          </article>
        </section>

        <section v-if="cv.languages.length" id="languages" class="detail-card reveal">
          <h2>{{ labels.languages }}</h2>
          <ul class="plain-list">
            <li v-for="item in cv.languages" :key="item.id">
              <strong>{{ item.name }}</strong><span v-if="item.proficiency">
                — {{ item.proficiency }}</span
              >
            </li>
          </ul>
        </section>
      </div>

      <section v-if="cv.certifications.length" id="certifications" class="detail-card reveal">
        <h2>{{ labels.certifications }}</h2>
        <div class="certificate-grid">
          <article v-for="item in cv.certifications" :key="item.id" class="detail-entry">
            <h3>{{ item.name }}</h3>
            <p v-if="item.provider">{{ item.provider }}</p>
            <p class="job-meta">
              {{ [item.workload, item.issued, item.credentialId].filter(Boolean).join(' · ') }}
            </p>
            <a
              v-if="item.verificationUrl"
              :href="item.verificationUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{
                cv.locale === 'ru'
                  ? 'Проверить сертификат'
                  : cv.locale === 'es'
                    ? 'Verificar certificado'
                    : 'Verify certificate'
              }}
              ↗
            </a>
            <div v-if="item.imageAssetId" class="certificate-preview">
              <ImageLightbox
                :src="`/cv-assets/${item.imageAssetId}`"
                :alt="item.name"
                variant="certificate"
                :caption="item.provider"
                width="160"
                height="110"
              />
            </div>
          </article>
        </div>
      </section>

      <section
        v-if="cv.skillGroups.length || cv.topSkills.length"
        id="skills"
        class="detail-card skills-card reveal"
      >
        <h2>{{ labels.skills }}</h2>
        <p v-if="cv.topSkills.length" class="top-skills">
          <strong
            >{{
              cv.locale === 'ru'
                ? 'Ключевые навыки'
                : cv.locale === 'es'
                  ? 'Competencias principales'
                  : 'Top skills'
            }}:</strong
          >
          {{ cv.topSkills.join(' · ') }}
        </p>
        <ul class="plain-list skill-groups">
          <li v-for="group in cv.skillGroups" :key="group.id">
            <strong>{{ group.category }}:</strong> {{ group.skills.join(', ') }}
          </li>
        </ul>
      </section>

      <slot name="recommendations" />

      <section v-if="cv.contacts.length" id="contact" class="contact reveal">
        <div class="section-title">
          <span class="section-dot" aria-hidden="true" />
          <h2>{{ labels.contact }}</h2>
        </div>
        <ul class="contact-links">
          <li v-for="contact in cv.contacts" :key="contact.id">
            <a v-if="contact.url" :href="contact.url" target="_blank" rel="noopener noreferrer">
              {{ contact.label }}: {{ contact.value }}
            </a>
            <span v-else>{{ contact.label }}: {{ contact.value }}</span>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped>
.education-languages {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}

#certifications {
  margin-bottom: 48px;
}

.education-languages > section {
  grid-column: auto;
}

.certificate-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}

.certificate-grid .detail-entry {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.certificate-preview {
  width: 160px;
  max-width: 100%;
  margin-top: 14px;
}

@media (width <= 650px) {
  .education-languages,
  .certificate-grid {
    grid-template-columns: 1fr;
  }
}

.company-heading {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.company-logo {
  flex: 0 0 56px;
  width: 56px;
  height: 56px;
  object-fit: contain;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: white;
  padding: 4px;
}
</style>
