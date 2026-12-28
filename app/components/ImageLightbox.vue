<script setup lang="ts">
defineOptions({ inheritAttrs: false });
defineProps<{
  loading?: 'eager' | 'lazy';
  src: string;
  alt: string;
  caption?: string;
  triggerClass?: string;
  variant?: 'certificate' | 'material' | 'portfolio';
}>();
const dialog = ref<HTMLDialogElement>();
const opened = ref(false);
let previousOverflow = '';
let trigger: HTMLElement | null = null;
function restore() {
  if (!opened.value) {
    return;
  }
  document.body.style.overflow = previousOverflow;
  opened.value = false;
  trigger?.focus();
}
function show(event: MouseEvent) {
  if (!dialog.value || opened.value) {
    return;
  }
  trigger = event.currentTarget as HTMLElement;
  previousOverflow = document.body.style.overflow;
  dialog.value.showModal();
  document.body.style.overflow = 'hidden';
  opened.value = true;
}
function close() {
  dialog.value?.close();
  restore();
}
function backdrop(event: MouseEvent) {
  if (event.target === dialog.value) {
    close();
  }
}
onBeforeUnmount(() => {
  if (opened.value) {
    dialog.value?.close();
    restore();
  }
});
</script>
<template>
  <button
    type="button"
    class="lightbox-trigger"
    :class="[triggerClass, variant ? `lightbox-trigger--${variant}` : undefined]"
    :aria-label="`Zoom: ${alt || 'image'}`"
    aria-haspopup="dialog"
    @click="show"
  >
    <img v-bind="$attrs" :src="src" :alt="alt" :loading="loading ?? 'lazy'" />
  </button>
  <ClientOnly>
    <Teleport to="body">
      <dialog
        ref="dialog"
        class="image-lightbox"
        :aria-label="alt || 'Image preview'"
        @click="backdrop"
        @cancel.prevent="close"
        @close="restore"
      >
        <div class="lightbox-content">
          <button
            type="button"
            class="lightbox-close"
            aria-label="Close image"
            autofocus
            @click="close"
          >
            ×
          </button>
          <img :src="opened ? src : undefined" :alt="alt" />
          <p v-if="caption || alt">{{ caption || alt }}</p>
        </div>
      </dialog>
    </Teleport>
  </ClientOnly>
</template>
<style scoped>
.lightbox-trigger {
  display: block;
  max-width: 100%;
  min-height: 0;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: inherit;
  background: none;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: zoom-in;
}

.lightbox-trigger:hover {
  border: 0;
  background: none;
}

.lightbox-trigger:focus-visible {
  outline: 2px solid var(--accent, #82dccd);
  outline-offset: 4px;
}

.lightbox-trigger img {
  display: block;
  max-width: 100%;
  object-fit: contain;
}

.lightbox-trigger--certificate img {
  width: 160px;
  height: auto;
  max-height: 110px;
  object-position: left center;
}

.lightbox-trigger--material {
  width: 100%;
}

.lightbox-trigger--material img {
  width: 100%;
  height: 140px;
  object-fit: cover;
  border-radius: 6px;
}

.lightbox-trigger--portfolio {
  width: 100%;
}

.lightbox-trigger--portfolio img {
  width: 100%;
  aspect-ratio: 4/3;
  object-fit: cover;
}

.image-lightbox {
  width: 100vw;
  max-width: 100vw;
  height: 100dvh;
  max-height: 100dvh;
  margin: 0;
  padding: 24px;
  border: 0;
  background: transparent;
  color: white;
  box-sizing: border-box;
}

.image-lightbox[open] {
  display: flex;
  align-items: center;
  justify-content: center;
}

.image-lightbox::backdrop {
  background: rgb(0 0 0 / 88%);
}

.lightbox-content {
  position: relative;
  width: fit-content;
  max-width: 100%;
  margin: auto;
  padding: 32px 0 0;
}

.lightbox-content > img {
  display: block;
  max-width: 100%;
  max-height: calc(100dvh - 130px);
  width: auto;
  height: auto;
  object-fit: contain;
  margin: auto;
}

.lightbox-content p {
  margin: 12px 0 0;
  text-align: center;
  font:
    14px/1.5 system-ui,
    sans-serif;
}

.lightbox-close {
  position: absolute;
  top: -8px;
  right: 0;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 50%;
  background: #25343b;
  color: white;
  font:
    30px/1 system-ui,
    sans-serif;
  cursor: pointer;
}
</style>
