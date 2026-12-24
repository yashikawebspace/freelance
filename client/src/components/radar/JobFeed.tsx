import { useCallback, useEffect, useRef, type KeyboardEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Box, CircularProgress } from '@mui/material';
import type { JobSummaryDTO } from '@fos/shared';
import { JobCard } from './JobCard.tsx';
import { useNow } from '../../hooks/useNow.ts';

interface Props {
  jobs: JobSummaryDTO[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  hasNextPage: boolean | undefined;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  connectCostLabel: (n: number) => string;
}

/** Virtualized live feed: only visible cards are in the DOM, so an all-day stream stays smooth. */
export function JobFeed({ jobs, selectedId, onSelect, hasNextPage, isFetchingNextPage, fetchNextPage, connectCostLabel }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const now = useNow(1000);

  const virtualizer = useVirtualizer({
    count: jobs.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 190,
    overscan: 6,
    gap: 12,
    getItemKey: (i) => jobs[i]?.id ?? i,
  });

  const items = virtualizer.getVirtualItems();
  const lastIndex = items.length ? items[items.length - 1]!.index : -1;

  // Infinite scroll: fetch the next cursor page when nearing the end.
  useEffect(() => {
    if (lastIndex >= jobs.length - 4 && hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [lastIndex, jobs.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Keyboard: ↑/↓ moves selection within the feed.
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const idx = jobs.findIndex((j) => j.id === selectedId);
      const next = jobs[Math.min(jobs.length - 1, Math.max(0, idx + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) {
        onSelect(next.id);
        virtualizer.scrollToIndex(jobs.indexOf(next), { align: 'auto' });
      }
    },
    [jobs, selectedId, onSelect, virtualizer],
  );

  return (
    <Box
      ref={parentRef}
      onKeyDown={onKeyDown}
      role="list"
      aria-label="Qualified job feed"
      sx={{ height: { xs: 'calc(100vh - 270px)', lg: 'calc(100vh - 250px)' }, minHeight: 420, overflowY: 'auto', pr: 0.5, mr: -0.5 }}
    >
      <Box sx={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {items.map((vi) => {
          const job = jobs[vi.index]!;
          return (
            <Box
              key={vi.key}
              data-index={vi.index}
              data-job-id={job.id}
              ref={virtualizer.measureElement}
              role="listitem"
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                ...(vi.index === 0 && {
                  animation: 'fosSlideIn .35s ease-out',
                  '@keyframes fosSlideIn': { from: { opacity: 0, transform: 'translateY(-6px)' }, to: { opacity: 1, transform: 'none' } },
                }),
              }}
              style={{ transform: `translateY(${vi.start}px)` }}
            >
              <JobCard job={job} selected={job.id === selectedId} now={now} onSelect={onSelect} connectCostLabel={connectCostLabel} />
            </Box>
          );
        })}
      </Box>
      {isFetchingNextPage && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <CircularProgress size={22} />
        </Box>
      )}
    </Box>
  );
}
