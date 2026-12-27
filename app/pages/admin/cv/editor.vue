<script setup lang="ts">
import type { CvLocaleProjection, Locale } from '~/types/content'
import { storeToRefs } from 'pinia'
import { useAdminCvEditorStore } from '~/stores/admin-cv-editor'
definePageMeta({ layout: 'admin', middleware: 'admin-auth' })
useSeoMeta({ title: 'Edit CV fields · Vikbite Admin', robots: 'noindex, nofollow' })
const route = useRoute()
const requestedLocale = (['en', 'ru', 'es'].includes(String(route.query.locale)) ? String(route.query.locale) : 'en') as Locale
const requestFetch = useRequestFetch()
const { data: cvData } = await useAsyncData('cv-editor-data', () => requestFetch<any>('/api/admin/cv'))
const source = cvData.value?.projections?.[requestedLocale] as CvLocaleProjection | undefined
const editor = useAdminCvEditorStore()
editor.initialize(requestedLocale, source, cvData.value?.document?.revision ?? 0)
const { locale, projection, baseRevision, previewId, busy, status, version, dirty, previewLinks } = storeToRefs(editor)
const allowLeave = ref(false)

function setLocale(next: string) {
  if (dirty.value && !window.confirm('Discard your unsaved edits and switch language?')) return
  window.location.assign(`/admin/cv/editor?locale=${next}`)
}
function invalidatePreview() { editor.invalidatePreview() }
async function preview() {
  const submittedVersion = version.value; busy.value = true; status.value = 'Preparing preview…'; previewId.value = ''
  try {
    const result = await $fetch<any>('/api/admin/cv/editor/preview', { method: 'POST', body: { locale: locale.value, projection: projection.value, baseRevision: baseRevision.value } })
    if (submittedVersion !== version.value) { status.value = 'The form changed while previewing. Preview again before publishing.'; return }
    previewId.value = result.previewId; previewLinks.value = result.previews ?? []
    status.value = `${result.changedBlockCount ?? 0} changed blocks. Open the preview to review it.`
  } catch (error: any) { status.value = (error?.data?.errors ?? [error?.data?.message ?? 'Could not prepare preview.']).join(' ') }
  finally { busy.value = false }
}
async function publish() {
  if (!previewId.value || !window.confirm('Publish this CV update now?')) return
  busy.value = true; status.value = 'Publishing…'
  try { const result = await $fetch<any>('/api/admin/cv/editor/publish', { method: 'POST', body: { locale: locale.value, projection: projection.value, previewId: previewId.value, baseRevision: baseRevision.value } }); status.value = result.cacheWarning ?? `Published revision ${result.revision}.`; allowLeave.value = true; await navigateTo('/admin/cv') }
  catch (error: any) { status.value = (error?.data?.errors ?? [error?.data?.message ?? 'Could not publish CV.']).join(' ') }
  finally { busy.value = false }
}
onBeforeRouteLeave(() => {
  if (!allowLeave.value && dirty.value && !window.confirm('Leave without publishing your unsaved edits?')) return false
  editor.clear()
})
</script>

<template>
  <main v-if="projection" class="admin-main">
    <NuxtLink to="/admin/cv">← CV import and revisions</NuxtLink>
    <div class="topline"><div><h1>Edit CV fields</h1><p class="muted">Edit existing text, preview the public page, then publish. Use the Markdown importer for structural changes.</p></div><label>Language<select :value="locale" @change="setLocale(($event.target as HTMLSelectElement).value)"><option value="en">English</option><option value="ru">Русский</option><option value="es">Español</option></select></label></div>
    <section class="admin-card"><h2>Profile</h2><div class="profile-grid">
      <label>Name<input v-model="projection.name" @input="invalidatePreview"></label><label>Role<input v-model="projection.role" @input="invalidatePreview"></label>
      <label class="full">LinkedIn headline<textarea v-model="projection.headline" @input="invalidatePreview"></textarea></label>
      <label class="full">Header lines (one per line)<textarea :value="projection.headerLines.join('\n')" @input="projection.headerLines = ($event.target as HTMLTextAreaElement).value.split(/\r?\n/); invalidatePreview()"></textarea></label>
    </div></section>
    <section v-for="(section, si) in projection.sections" :key="section.id" class="admin-card section-card"><div class="section-title"><h2>Section {{ si + 1 }}</h2><label>Section title<input v-model="section.title" @input="invalidatePreview"></label></div>
      <article v-for="(block, bi) in section.blocks" :key="block.id" class="block-card"><h3>{{ block.type === 'list' ? `Bullet list ${bi + 1}` : block.type === 'subheading' ? `Subheading ${bi + 1} (H${block.level})` : `Paragraph ${bi + 1}` }}</h3>
        <template v-if="block.type === 'list'"><label v-for="(_, ii) in block.items" :key="ii">Bullet {{ ii + 1 }}<textarea v-model="block.items[ii]" @input="invalidatePreview"></textarea></label></template>
        <label v-else>Text<textarea v-model="block.text" @input="invalidatePreview"></textarea></label>
      </article>
    </section>
    <div class="actions"><button class="primary" :disabled="busy" @click="preview">Preview changes</button><button :disabled="busy || !previewId" @click="publish">Publish</button><p class="status" role="status" aria-live="polite">{{ status }}</p><div v-if="previewLinks.length" class="preview-links"><a v-for="link in previewLinks" :key="link.url" :href="link.url" target="_blank" rel="noopener noreferrer">Open {{ link.locale.toUpperCase() }} preview ↗</a></div></div>
  </main>
  <main v-else class="admin-main"><h1>CV editor</h1><p class="status">Could not load CV data.</p></main>
</template>
<style scoped>.topline{display:flex;align-items:end;justify-content:space-between;gap:20px;margin:20px 0}.topline label{width:150px}.profile-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.profile-grid label.full{grid-column:1/-1}.section-card{margin-top:16px}.section-title{display:grid;grid-template-columns:1fr 2fr;align-items:center;gap:14px}.block-card{margin-top:12px;padding:16px;border:1px solid #34464b;border-radius:10px;background:#172228}.actions{position:sticky;bottom:12px;display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:22px;padding:14px;border:1px solid #40535a;border-radius:12px;background:#10171cf2;box-shadow:0 8px 30px #0006}.actions .status{flex:1 1 220px;margin:0}.preview-links{width:100%}.preview-links a{margin-right:14px}@media(max-width:680px){.topline{align-items:flex-start;flex-direction:column}.profile-grid{grid-template-columns:1fr}.profile-grid label.full{grid-column:auto}.section-title{grid-template-columns:1fr}}</style>
