import { defineStore } from 'pinia';
import type { CvLocaleProjection, Locale } from '~/types/content';

export const useAdminCvEditorStore = defineStore('admin-cv-editor', {
  state: () => ({
    locale: 'en' as Locale,
    initial: null as CvLocaleProjection | null,
    projection: null as CvLocaleProjection | null,
    baseRevision: 0,
    previewId: '',
    previewLinks: [] as Array<{ locale: Locale; url: string }>,
    previewing: false,
    publishing: false,
    signingOut: false,
    status: 'Make a preview before publishing.',
    version: 0,
  }),
  getters: {
    locked: (state) => state.publishing || state.signingOut,
    dirty: (state) =>
      Boolean(
        state.projection &&
        state.initial &&
        JSON.stringify(state.projection) !== JSON.stringify(state.initial),
      ),
  },
  actions: {
    initialize(locale: Locale, projection: CvLocaleProjection | undefined, revision: number) {
      this.locale = locale;
      this.initial = projection ? JSON.parse(JSON.stringify(projection)) : null;
      this.projection = projection ? JSON.parse(JSON.stringify(projection)) : null;
      this.baseRevision = revision;
      this.previewId = '';
      this.previewLinks = [];
      this.previewing = false;
      this.publishing = false;
      this.status = 'Make a preview before publishing.';
      this.version = 0;
    },
    confirmDiscard(prompt: string) {
      return !this.dirty || window.confirm(prompt);
    },
    invalidatePreview() {
      this.version += 1;
      this.previewId = '';
      this.previewLinks = [];
      this.status = 'Changes made. Preview again before publishing.';
    },
    clear() {
      this.initial = null;
      this.projection = null;
      this.previewId = '';
      this.previewLinks = [];
      this.previewing = false;
      this.publishing = false;
      this.status = '';
      this.version = 0;
    },
  },
});
