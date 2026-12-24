import { useEffect, useId, useRef, useState } from 'react';
import { Box, Button, Skeleton, Typography, useColorScheme } from '@mui/material';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import { downloadBlob } from '../../lib/api.ts';

// mermaid (large) is dynamically imported ONLY when a diagram is actually rendered.
type MermaidApi = typeof import('mermaid').default;
let mermaidPromise: Promise<MermaidApi> | null = null;
const loadMermaid = () => (mermaidPromise ??= import('mermaid').then((m) => m.default));

/** Defense-in-depth after mermaid's own sanitization: parse as SVG and strip anything active. */
function toSafeSvgNode(svg: string): SVGSVGElement | null {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
  root.querySelectorAll('script, foreignObject, iframe, object, embed').forEach((n) => n.remove());
  root.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on') || ((name === 'href' || name === 'xlink:href') && !val.startsWith('#'))) el.removeAttribute(attr.name);
    }
  });
  return document.importNode(root, true) as unknown as SVGSVGElement;
}

export function MermaidDiagram({ code, fileName = 'proposed_architecture.svg' }: { code: string; fileName?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rawId = useId();
  const { mode, systemMode } = useColorScheme();
  const dark = (mode === 'system' ? systemMode : mode) === 'dark';
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const svgRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!code.trim() || !host) return;
    setState('loading');
    void (async () => {
      try {
        const mermaid = await loadMermaid();
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict', // DOMPurify-sanitized labels, no click handlers / scripts
          theme: dark ? 'dark' : 'neutral',
          flowchart: { htmlLabels: false }, // plain SVG text — no <foreignObject> HTML
          fontFamily: 'Plus Jakarta Sans Variable, system-ui, sans-serif',
        });
        const id = `mmd-${rawId.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now()}`;
        const { svg } = await mermaid.render(id, code);
        if (cancelled) return;
        const node = toSafeSvgNode(svg);
        if (!node) throw new Error('Invalid SVG');
        host.replaceChildren(node);
        svgRef.current = new XMLSerializer().serializeToString(node);
        setState('ready');
      } catch {
        if (!cancelled) {
          host.replaceChildren();
          setState('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, rawId, dark]);

  if (!code.trim()) return null;

  return (
    <Box>
      <Box
        sx={(t) => ({
          position: 'relative',
          borderRadius: 3,
          border: `1px solid ${t.vars.palette.divider}`,
          bgcolor: t.vars.palette.background.default,
          p: 2,
          minHeight: 96,
          overflowX: 'auto',
        })}
      >
        {state === 'loading' && <Skeleton variant="rounded" height={140} />}
        {state === 'error' && (
          <Box>
            <Typography variant="body2" color="text.secondary">
              Diagram could not be rendered. Raw Mermaid source:
            </Typography>
            <Box component="pre" sx={{ mt: 1, fontFamily: 'monospace', fontSize: 12, whiteSpace: 'pre-wrap', m: 0 }}>
              {code}
            </Box>
          </Box>
        )}
        <Box ref={hostRef} className="mermaid-host" role="img" aria-label="Proposed architecture diagram" sx={{ display: 'flex', justifyContent: 'center' }} />
      </Box>
      {state === 'ready' && (
        <Button
          size="small"
          startIcon={<DownloadRounded />}
          sx={{ mt: 1 }}
          onClick={() => downloadBlob(new Blob([svgRef.current], { type: 'image/svg+xml' }), fileName)}
        >
          Download SVG
        </Button>
      )}
    </Box>
  );
}

export default MermaidDiagram;
