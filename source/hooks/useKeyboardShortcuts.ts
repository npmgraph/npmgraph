import { useEffect } from 'react';
import { SEARCH_FIELD_ID } from '../lib/constants.ts';

function handleKeyPress(event_: KeyboardEvent) {
  const { nodeName } = event_.target as HTMLElement;
  // Focus search field with "/", unless typing in a field
  if (nodeName === 'INPUT' || nodeName === 'TEXTAREA' || event_.key !== '/') {
    return;
  }

  event_.preventDefault();
  document.getElementById(SEARCH_FIELD_ID)?.focus();
}

// Focus the search field with Cmd/Ctrl+F, instead of the browser's find
function handleKeyDown(event_: KeyboardEvent) {
  const field = document.getElementById(SEARCH_FIELD_ID);
  if (
    !(field instanceof HTMLInputElement) ||
    !(event_.metaKey || event_.ctrlKey) ||
    event_.altKey ||
    event_.shiftKey ||
    event_.key.toLowerCase() !== 'f'
  ) {
    return;
  }

  event_.preventDefault();
  field.focus();
  field.select();
}

// Ad-hoc code for handling keyboard shortcuts. If/when we need something more sophisticated, we should consider using a library like `mousetrap`.
export function useKeyboardShortcuts() {
  useEffect(() => {
    document.addEventListener('keypress', handleKeyPress);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keypress', handleKeyPress);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
}
