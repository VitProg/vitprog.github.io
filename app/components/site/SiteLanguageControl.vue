<script setup lang="ts">
import type { Locale } from '~/types/content';

const props = defineProps<{
  navigation: ReturnType<typeof useSiteNavigation>;
  pickers: ReturnType<typeof useSitePickers>;
}>();
const { locale, labels, languageHref, languageOptions } = props.navigation;
const {
  activeMobileMenu,
  languagePicker,
  languageTrigger,
  toggleMobileMenu,
  closeMobileMenu,
  handlePickerTriggerKeydown,
  handlePickerMenuKeydown,
} = props.pickers;

function chooseLanguage(code: Locale) {
  closeMobileMenu();
  void navigateTo(languageHref(code));
}
</script>

<template>
  <div class="langs" aria-label="Language">
    <NuxtLink
      v-for="code in ['en', 'ru', 'es'] as Locale[]"
      :key="code"
      :to="languageHref(code)"
      :aria-current="locale === code ? 'page' : undefined"
      >{{ code.toUpperCase() }}</NuxtLink
    >
  </div>
  <div ref="languagePicker" class="mobile-picker language-picker">
    <button
      ref="languageTrigger"
      class="mobile-picker-trigger language-trigger"
      type="button"
      :aria-label="`${labels.language}: ${locale.toUpperCase()}`"
      aria-haspopup="menu"
      aria-controls="mobile-language-menu"
      :aria-expanded="activeMobileMenu === 'language'"
      @click="toggleMobileMenu('language')"
      @keydown="handlePickerTriggerKeydown($event, 'language')"
    >
      <span>{{ locale.toUpperCase() }}</span>
      <span class="picker-chevron" aria-hidden="true" />
    </button>
    <div
      v-show="activeMobileMenu === 'language'"
      id="mobile-language-menu"
      class="mobile-picker-menu"
      role="menu"
      :aria-label="labels.language"
      @keydown="handlePickerMenuKeydown($event, 'language')"
    >
      <button
        v-for="option in languageOptions"
        :key="option.code"
        class="mobile-picker-item"
        type="button"
        role="menuitemradio"
        :aria-checked="locale === option.code"
        @click="chooseLanguage(option.code)"
      >
        <span class="picker-code">{{ option.code.toUpperCase() }}</span>
        <span>{{ option.name }}</span>
      </button>
    </div>
  </div>
</template>
