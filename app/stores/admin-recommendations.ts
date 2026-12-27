import { defineStore } from 'pinia';
import { apiErrorMessage } from '~/utils/api-errors';

export interface AdminRecommendation {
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
  authorName: string;
  authorRole: string;
  text: string;
  locale: 'en' | 'ru' | 'es';
  linkedinUrl: string;
  date: string | null;
}
const emptyForm = (): RecommendationInput => ({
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
    busy: false,
    message: '',
  }),
  actions: {
    async load() {
      this.busy = true;
      try {
        const requestFetch = useRequestFetch();
        const result = await requestFetch<{ recommendations: AdminRecommendation[] }>(
          '/api/admin/recommendations',
        );
        this.items = result.recommendations;
        this.message = '';
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not load recommendations.');
      } finally {
        this.busy = false;
      }
    },
    startEdit(item: AdminRecommendation) {
      this.editing = item.id;
      this.form = {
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
      this.busy = true;
      this.message = 'Saving…';
      try {
        const url = this.editing
          ? `/api/admin/recommendations/${this.editing}`
          : '/api/admin/recommendations';
        await $fetch(url, { method: this.editing ? 'PUT' : 'POST', body: this.form });
        this.cancelEdit();
        await this.load();
        this.message = 'Recommendation saved.';
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not save this recommendation.');
      } finally {
        this.busy = false;
      }
    },
    async mutate(item: AdminRecommendation, method: 'PATCH' | 'DELETE') {
      if (method === 'DELETE' && !window.confirm('Delete this recommendation?')) {
        return;
      }
      this.busy = true;
      try {
        await $fetch(`/api/admin/recommendations/${item.id}`, {
          method,
          ...(method === 'PATCH' ? { body: { visible: !item.visible } } : {}),
        });
        await this.load();
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not update this recommendation.');
      } finally {
        this.busy = false;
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
      this.busy = true;
      try {
        const result = await $fetch<{ recommendations: AdminRecommendation[] }>(
          '/api/admin/recommendations/reorder',
          { method: 'POST', body: { ids: reordered.map(({ id }) => id) } },
        );
        this.items = result.recommendations;
      } catch (error: unknown) {
        this.message = apiErrorMessage(error, 'Could not reorder recommendations.');
      } finally {
        this.busy = false;
      }
    },
  },
});
