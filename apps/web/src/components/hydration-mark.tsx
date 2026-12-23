'use client';

import { useEffect } from 'react';

/**
 * Marks the page as interactive (`<html data-ready="1">`) once React has hydrated it. Before that, a form submitted
 * by a very fast click is sent by the browser itself (as POST, never with values in the address). Tests wait for this
 * mark instead of guessing with timeouts.
 */
export function HydrationMark() {
  useEffect(() => {
    document.documentElement.dataset.ready = '1';
  }, []);
  return null;
}
