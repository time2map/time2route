import { useCallback, useEffect, useRef, useState } from 'react';

type CopyState = 'idle' | 'copying' | 'copied' | 'error';

const COPIED_RESET_MS = 2200;

function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M10 13a5 5 0 0 1 0-7l1-1a5 5 0 0 1 7 7l-1 1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M14 11a5 5 0 0 1 0 7l-1 1a5 5 0 0 1-7-7l1-1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 12.5 10 16.5 18 8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="copy-route-link-spinner">
      <circle
        cx="12"
        cy="12"
        r="8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="40"
        strokeDashoffset="12"
      />
    </svg>
  );
}

const stateLabel: Record<CopyState, string> = {
  idle: 'Share a route',
  copying: 'Copying link…',
  copied: 'Link copied!',
  error: 'Could not copy'
};

export function CopyRouteLinkButton() {
  const [state, setState] = useState<CopyState>('idle');
  const resetTimerRef = useRef<number | null>(null);

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current != null) {
      globalThis.window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearResetTimer, [clearResetTimer]);

  const handleCopy = useCallback(async () => {
    if (state === 'copying') {
      return;
    }

    clearResetTimer();
    setState('copying');

    try {
      const url = globalThis.location?.href;
      if (!url) {
        throw new Error('URL unavailable');
      }

      await navigator.clipboard.writeText(url);
      setState('copied');

      resetTimerRef.current = globalThis.window.setTimeout(() => {
        setState('idle');
        resetTimerRef.current = null;
      }, COPIED_RESET_MS);
    } catch {
      setState('error');
      resetTimerRef.current = globalThis.window.setTimeout(() => {
        setState('idle');
        resetTimerRef.current = null;
      }, COPIED_RESET_MS);
    }
  }, [clearResetTimer, state]);

  const icon = (() => {
    if (state === 'copied') {
      return <CheckIcon />;
    }
    if (state === 'copying') {
      return <SpinnerIcon />;
    }
    return <LinkIcon />;
  })();

  return (
    <button
      type="button"
      className={`copy-route-link-btn copy-route-link-btn--${state}`}
      onClick={() => void handleCopy()}
      disabled={state === 'copying'}
      aria-live="polite"
      aria-busy={state === 'copying'}>
      <span className="copy-route-link-btn-icon" key={state}>
        {icon}
      </span>
      <span className="copy-route-link-btn-label">{stateLabel[state]}</span>
    </button>
  );
}
