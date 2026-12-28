<script setup lang="ts">
import type { SiteThemeMode } from '~/composables/useSiteTheme';

const props = defineProps<{
  navigation: ReturnType<typeof useSiteNavigation>;
  pickers: ReturnType<typeof useSitePickers>;
}>();
const { labels } = props.navigation;
const { themeMode, themeOptions, currentThemeLabel, setTheme } = useSiteTheme(labels);
const {
  activeMobileMenu,
  themePicker,
  themeTrigger,
  toggleMobileMenu,
  closeMobileMenu,
  handlePickerTriggerKeydown,
  handlePickerMenuKeydown,
} = props.pickers;

function chooseTheme(mode: SiteThemeMode) {
  setTheme(mode);
  closeMobileMenu(true);
}

function changeThemeFromSelect(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (value === 'light' || value === 'dark' || value === 'auto') {
    setTheme(value);
  }
}
</script>

<template>
  <div ref="themePicker" class="mobile-picker theme-picker">
    <button
      ref="themeTrigger"
      class="mobile-picker-trigger theme-trigger"
      type="button"
      :aria-label="`${labels.theme}: ${currentThemeLabel}`"
      aria-haspopup="menu"
      aria-controls="mobile-theme-menu"
      :aria-expanded="activeMobileMenu === 'theme'"
      @click="toggleMobileMenu('theme')"
      @keydown="handlePickerTriggerKeydown($event, 'theme')"
    >
      <ThemeIcons />
      <span class="picker-chevron" aria-hidden="true" />
    </button>
    <div
      v-show="activeMobileMenu === 'theme'"
      id="mobile-theme-menu"
      class="mobile-picker-menu theme-picker-menu"
      role="menu"
      :aria-label="labels.theme"
      @keydown="handlePickerMenuKeydown($event, 'theme')"
    >
      <button
        v-for="option in themeOptions"
        :key="option.value"
        class="mobile-picker-item"
        type="button"
        role="menuitemradio"
        :aria-checked="themeMode === option.value"
        @click="chooseTheme(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
  <label class="select-control theme-control"
    ><ThemeIcons class="control-icon" rounded /><span class="sr-only">{{ labels.theme }}</span
    ><select :aria-label="labels.theme" :value="themeMode" @change="changeThemeFromSelect($event)">
      <option v-for="option in themeOptions" :key="option.value" :value="option.value">
        {{ option.label }}
      </option></select
    ><span class="chevron" aria-hidden="true"
      ><svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m7 10 5 5 5-5" /></svg></span
  ></label>
</template>
