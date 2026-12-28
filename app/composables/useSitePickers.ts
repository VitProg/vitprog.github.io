export function useSitePickers() {
  const activeMobileMenu = ref<'language' | 'theme' | null>(null);
  const languagePicker = ref<HTMLElement | null>(null);
  const themePicker = ref<HTMLElement | null>(null);
  const languageTrigger = ref<HTMLButtonElement | null>(null);
  const themeTrigger = ref<HTMLButtonElement | null>(null);

  function pickerFor(menu: 'language' | 'theme') {
    return menu === 'language' ? languagePicker.value : themePicker.value;
  }

  function triggerFor(menu: 'language' | 'theme') {
    return menu === 'language' ? languageTrigger.value : themeTrigger.value;
  }

  function openMobileMenu(menu: 'language' | 'theme') {
    activeMobileMenu.value = menu;
    void nextTick(() => {
      const root = pickerFor(menu);
      const selected = root?.querySelector<HTMLButtonElement>(
        '[role="menuitemradio"][aria-checked="true"]',
      );
      const first = root?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
      (selected ?? first)?.focus();
    });
  }

  function toggleMobileMenu(menu: 'language' | 'theme') {
    if (activeMobileMenu.value === menu) {
      activeMobileMenu.value = null;
      return;
    }
    openMobileMenu(menu);
  }

  function closeMobileMenu(restoreFocus = false) {
    const menu = activeMobileMenu.value;
    activeMobileMenu.value = null;
    if (restoreFocus && menu) {
      void nextTick(() => triggerFor(menu)?.focus());
    }
  }

  function handlePickerTriggerKeydown(event: KeyboardEvent, menu: 'language' | 'theme') {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openMobileMenu(menu);
    }
  }

  function handlePickerMenuKeydown(event: KeyboardEvent, menu: 'language' | 'theme') {
    const items = Array.from(
      pickerFor(menu)?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
    );
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number;
    if (event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % items.length;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = items.length - 1;
    } else if (event.key === 'Tab') {
      closeMobileMenu();
      return;
    } else {
      return;
    }
    event.preventDefault();
    items[nextIndex]?.focus();
  }

  function handleDocumentKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && activeMobileMenu.value) {
      event.preventDefault();
      closeMobileMenu(true);
    }
  }

  function handleDocumentPointerdown(event: PointerEvent) {
    if (
      activeMobileMenu.value &&
      !languagePicker.value?.contains(event.target as Node) &&
      !themePicker.value?.contains(event.target as Node)
    ) {
      closeMobileMenu();
    }
  }

  onMounted(() => {
    document.addEventListener('keydown', handleDocumentKeydown);
    document.addEventListener('pointerdown', handleDocumentPointerdown);
  });
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', handleDocumentKeydown);
    document.removeEventListener('pointerdown', handleDocumentPointerdown);
  });
  return {
    activeMobileMenu,
    languagePicker,
    themePicker,
    languageTrigger,
    themeTrigger,
    toggleMobileMenu,
    closeMobileMenu,
    handlePickerTriggerKeydown,
    handlePickerMenuKeydown,
  };
}
