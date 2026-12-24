import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Renders children into #print-root (hidden on screen; the ONLY thing visible when printing — see print.css). */
export function PrintPortal({ children }: { children: ReactNode }) {
  const el = typeof document !== 'undefined' ? document.getElementById('print-root') : null;
  return el ? createPortal(children, el) : null;
}
