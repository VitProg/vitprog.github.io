import { defineStore } from 'pinia';
import { apiErrorMessage } from '~/utils/api-errors';

export interface AdminRecommendation {
  avatarAssetId?: string;
  authorProfileUrl?: string;
  relationship?: string;
  id: string;
  authorName: string;
  authorRole?: string | null;
  text: string;
  locale: 'en' | 'ru' | 'es';
  linkedinUrl: string;
  date?: string | null;
  visible: boolean;
  position?: number;
}
export interface RecommendationInput {
  avatarAssetId: string;
  authorProfileUrl: string;
  relationship: string;
  authorName: string;
  authorRole: string;
  text: string;
  locale: 'en' | 'ru' | 'es';
  linkedinUrl: string;
  date: string | null;
}
const emptyForm = (): RecommendationInput => ({
  avatarAssetId: '',
  authorProfileUrl: '',
  relationship: '',
  authorName: '',
  authorRole: '',
  text: '',
  locale: 'en',
  linkedinUrl: '',
  date: null,
});

export const useAdminRecommendationsStore = defineStore('admin-recommendations', {
  state: () => ({
    items: [] as AdminRecommendation[],
    form: emptyForm(),
    editing: null as string | null,
    pending: 0,
    message: '',
  }),
  getters: {
    busy: (state) => state.pending > 0,
  },
  actions: {
    async load() {
      this.pending++;
      try {
        const requestFetch = useRequestFetch();
        const result = await requestFetch<{ recommendations: AdminRecommendation[] }>(
          '/api/admin/recommendations',
        );
        this.items = result.recommendations;
        this.message = '';
        return true;
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not load recommendations.');
        return false;
      } finally {
        this.pending--;
      }
    },
    startEdit(item: AdminRecommendation) {
      this.editing = item.id;
      this.form = {
        avatarAssetId: item.avatarAssetId ?? '',
        authorProfileUrl: item.authorProfileUrl ?? '',
        relationship: item.relationship ?? '',
        authorName: item.authorName,
        authorRole: item.authorRole ?? '',
        text: item.text,
        locale: item.locale,
        linkedinUrl: item.linkedinUrl,
        date: item.date ?? null,
      };
    },
    cancelEdit() {
      this.editing = null;
      this.form = emptyForm();
    },
    async save() {
      this.pending++;
      this.message = 'Saving…';
      try {
        const url = this.editing
          ? `/api/admin/recommendations/${this.editing}`
          : '/api/admin/recommendations';
        await $fetch(url, { method: this.editing ? 'PUT' : 'POST', body: this.form });
        this.cancelEdit();
        const refreshed = await this.load();
        this.message = refreshed
          ? 'Recommendation saved.'
          : `Recommendation saved, but the list could not be refreshed. ${this.message}`;
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not save this recommendation.');
      } finally {
        this.pending--;
      }
    },
    async mutate(item: AdminRecommendation, method: 'PATCH' | 'DELETE') {
      if (method === 'DELETE' && !window.confirm('Delete this recommendation?')) {
        return;
      }
      this.pending++;
      try {
        await $fetch(`/api/admin/recommendations/${item.id}`, {
          method,
          ...(method === 'PATCH' ? { body: { visible: !item.visible } } : {}),
        });
        await this.load();
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not update this recommendation.');
      } finally {
        this.pending--;
      }
    },
    async move(index: number, direction: -1 | 1) {
      const target = index + direction;
      if (target < 0 || target >= this.items.length) {
        return;
      }
      const reordered = [...this.items];
      const sourceItem = reordered[index];
      const targetItem = reordered[target];
      if (!sourceItem || !targetItem) {
        return;
      }
      reordered[index] = targetItem;
      reordered[target] = sourceItem;
      this.pending++;
      try {
        const result = await $fetch<{ recommendations: AdminRecommendation[] }>(
          '/api/admin/recommendations/reorder',
          { method: 'POST', body: { ids: reordered.map(({ id }) => id) } },
        );
        this.items = result.recommendations;
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not reorder recommendations.');
      } finally {
        this.pending--;
      }
    },
  },
});
