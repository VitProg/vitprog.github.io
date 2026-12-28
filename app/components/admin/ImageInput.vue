<script setup lang="ts">
const props = defineProps<{ label: string; disabled?: boolean }>();
const emit = defineEmits<{ select: [file: File] }>();
const inputId = useId();
const zone = ref<HTMLElement>();
const input = ref<HTMLInputElement>();
const dragging = ref(false);
const error = ref('');
const readingClipboard = ref(false);
let dragDepth = 0;
function blocked() {
  return props.disabled || Boolean(zone.value?.closest('fieldset:disabled'));
}
function accept(files: File[]) {
  if (blocked()) {
    return;
  }
  error.value = '';
  if (files.length !== 1) {
    error.value = 'Choose one image at a time.';
    return;
  }
  const file = files[0]!;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    error.value = 'Use a JPEG, PNG or WebP image.';
    return;
  }
  if (!file.size || file.size > 8 * 1024 * 1024) {
    error.value = 'Images must be at most 8 MiB.';
    return;
  }
  emit('select', file);
}
function choose(event: Event) {
  const element = event.target as HTMLInputElement;
  if (element.files?.length) {
    accept(Array.from(element.files));
  }
  element.value = '';
}
function enter(event: DragEvent) {
  if (blocked() || !event.dataTransfer?.types.includes('Files')) {
    return;
  }
  event.preventDefault();
  dragDepth++;
  dragging.value = true;
}
function leave() {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) {
    dragging.value = false;
  }
}
function over(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) {
    return;
  }
  event.preventDefault();
  event.dataTransfer.dropEffect = blocked() ? 'none' : 'copy';
}
function drop(event: DragEvent) {
  event.preventDefault();
  dragging.value = false;
  dragDepth = 0;
  if (event.dataTransfer?.files.length) {
    accept(Array.from(event.dataTransfer.files));
  }
}
function paste(event: ClipboardEvent) {
  if (blocked()) {
    return;
  }
  const files = Array.from(event.clipboardData?.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file));
  if (!files.length) {
    return;
  }
  event.preventDefault();
  accept(files);
}
async function pasteFromClipboard() {
  if (blocked() || readingClipboard.value) {
    return;
  }
  error.value = '';
  if (!navigator.clipboard?.read) {
    error.value =
      'Clipboard access is unavailable here. Focus this area and paste with Ctrl+V / ⌘V.';
    return;
  }
  readingClipboard.value = true;
  try {
    const items = await navigator.clipboard.read();
    const files: File[] = [];
    for (const item of items) {
      const type = item.types.find((value) =>
        ['image/png', 'image/jpeg', 'image/webp'].includes(value),
      );
      if (type) {
        const blob = await item.getType(type);
        files.push(
          new File([blob], `clipboard.${type === 'image/jpeg' ? 'jpg' : type.slice(6)}`, { type }),
        );
      }
    }
    if (!files.length) {
      error.value = 'No supported image found in the clipboard.';
      return;
    }
    accept(files);
  } catch {
    error.value = 'Could not read the clipboard. Allow clipboard access or use Ctrl+V / ⌘V.';
  } finally {
    readingClipboard.value = false;
  }
}
function keydown(event: KeyboardEvent) {
  if (event.target !== zone.value || blocked() || !['Enter', ' '].includes(event.key)) {
    return;
  }
  event.preventDefault();
  input.value?.click();
}
</script>
<template>
  <div
    ref="zone"
    class="image-input"
    :class="{ 'image-input--dragging': dragging }"
    role="group"
    :aria-label="label"
    :aria-disabled="Boolean(disabled)"
    :tabindex="disabled ? -1 : 0"
    @dragenter="enter"
    @dragover="over"
    @dragleave="leave"
    @drop="drop"
    @paste="paste"
    @keydown="keydown"
  >
    <label :for="inputId">{{ label }}</label>
    <input
      :id="inputId"
      ref="input"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      :disabled="disabled"
      @change="choose"
    />
    <button type="button" :disabled="disabled || readingClipboard" @click="pasteFromClipboard">
      {{ readingClipboard ? 'Reading clipboard…' : 'Paste image' }}
    </button>
    <p class="image-input-hint">
      Drop an image here, choose a file, or focus this area and paste with Ctrl+V / ⌘V. JPEG, PNG,
      WebP · up to 8 MiB.
    </p>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
<style scoped>
.image-input {
  padding: 16px;
  border: 2px dashed #52676b;
  border-radius: 10px;
  margin: 12px 0;
}

.image-input:focus-visible,
.image-input--dragging {
  border-color: #79d8c5;
  outline: 2px solid #79d8c5;
  outline-offset: 2px;
  background: #203b3d;
}

.image-input[aria-disabled='true'] {
  opacity: 0.6;
}

.image-input-hint {
  margin: 8px 0 0;
  font-size: 0.85rem;
}
</style>
