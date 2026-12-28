<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: string[];
    label: string;
    placeholder?: string;
  }>(),
  { placeholder: 'Type a value and press Enter' },
);

const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>();
const draft = ref('');
const editingIndex = ref<number | null>(null);
const editValue = ref('');
const editInputs = ref<HTMLInputElement[]>([]);

function addValue() {
  const value = draft.value.trim();
  if (!value) {
    return;
  }
  emit('update:modelValue', [...props.modelValue, value]);
  draft.value = '';
}

function handleEntryKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault();
    addValue();
  }
}

async function startEditing(index: number) {
  editingIndex.value = index;
  editValue.value = props.modelValue[index] ?? '';
  await nextTick();
  editInputs.value[0]?.focus();
}

function saveEdit() {
  const index = editingIndex.value;
  if (index === null) {
    return;
  }
  const value = editValue.value.trim();
  if (value) {
    const next = [...props.modelValue];
    next[index] = value;
    emit('update:modelValue', next);
  }
  editingIndex.value = null;
}

function removeValue(index: number) {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, itemIndex) => itemIndex !== index),
  );
}
</script>

<template>
  <div class="string-list-editor">
    <span class="string-list-label">{{ label }}</span>
    <div class="string-list-box">
      <span v-for="(value, index) in modelValue" :key="`${index}-${value}`" class="string-tag">
        <input
          v-if="editingIndex === index"
          ref="editInputs"
          v-model="editValue"
          class="string-tag-edit"
          :aria-label="`Edit ${label}`"
          @keydown.enter.prevent="saveEdit"
          @keydown.esc="editingIndex = null"
          @blur="saveEdit"
        />
        <button
          v-else
          class="string-tag-value"
          type="button"
          :aria-label="`Edit ${value}`"
          @click="startEditing(index)"
        >
          {{ value }}
        </button>
        <button
          class="string-tag-remove"
          type="button"
          :aria-label="`Remove ${value}`"
          @click="removeValue(index)"
        >
          ×
        </button>
      </span>
      <input
        v-model="draft"
        class="string-tag-entry"
        :aria-label="label"
        :placeholder="placeholder"
        @keydown="handleEntryKeydown"
      />
      <button class="string-tag-add" type="button" @click="addValue">Add</button>
    </div>
    <small>Click a tag to edit it. Press Enter to add a new one.</small>
  </div>
</template>

<style scoped>
.string-list-editor {
  display: grid;
  gap: 7px;
  min-width: 0;
  margin: 14px 0;
}

.string-list-label {
  font-size: 0.9rem;
  font-weight: 650;
}

.string-list-box {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 48px;
  padding: 8px;
  border: 1px solid #40535a;
  border-radius: 9px;
  background: #111b20;
}

.string-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  max-width: 100%;
  padding: 2px 4px 2px 9px;
  border: 1px solid #40535a;
  border-radius: 999px;
  background: #1b3034;
  color: #e7f0eb;
}

.string-tag-value,
.string-tag-remove,
.string-tag-add {
  min-height: 30px;
  padding: 3px 7px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.string-tag-value {
  overflow-wrap: anywhere;
  text-align: left;
}

.string-tag-remove {
  color: #a9efda;
  font-size: 1.15rem;
}

.string-tag-add {
  border: 1px solid #40535a;
  border-radius: 7px;
  color: #a9efda;
}

.string-list-editor input.string-tag-entry,
.string-list-editor input.string-tag-edit {
  width: auto;
  min-width: 150px;
  max-width: 100%;
  flex: 1 1 180px;
  padding: 7px 9px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #e7f0eb;
  font: inherit;
}

.string-tag-edit {
  min-width: 100px;
  max-width: 260px;
}

.string-list-editor small {
  color: #9fb2ab;
  font-size: 0.78rem;
}
</style>
