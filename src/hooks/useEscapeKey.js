import { useEffect } from 'react';

/**
 * Invokes onEscape when the user presses Escape while isOpen is true.
 */
export function useEscapeKey(isOpen, onEscape) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onEscape();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onEscape]);
}

export default useEscapeKey;
