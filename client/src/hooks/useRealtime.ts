import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { toast } from '../components/kit/toast.tsx';
import { INVALIDATION_MAP, QK, SOCKET_EVENT, type JobSummaryDTO, type RealtimeEvent } from '@fos/shared';
import { useAuth } from '../store/auth.ts';
import { useUi } from '../store/ui.ts';
import { refreshSession } from '../lib/api.ts';
import { prependToInfiniteLists } from '../api/cache.ts';
import { playChime } from '../lib/chime.ts';
import { usdShort } from '../lib/format.ts';

const AUTH_ERRORS = /unauthori[sz]ed|jwt|token|auth/i;

/**
 * One Socket.IO connection per logged-in session.
 *  - `job/created` with payload → instant prepend into cached feeds + chime + toast
 *  - every other event → batched (150ms) invalidation of INVALIDATION_MAP[entity]
 *  - reconnect → invalidate everything (we may have missed events while offline)
 *  - auth failure / server-side disconnect on token expiry → refresh token → reconnect
 */
export function useRealtime(): void {
  const qc = useQueryClient();
  const authed = useAuth((s) => s.status === 'authed');

  useEffect(() => {
    if (!authed) return;
    const setStatus = useUi.getState().setSocketStatus;
    setStatus('connecting');

    const socket: Socket = io({
      path: '/socket.io',
      transports: ['websocket'],
      withCredentials: true,
      auth: (cb) => cb({ token: useAuth.getState().accessToken }),
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
    });

    // ── batched invalidation ──
    const pending = new Set<string>();
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleInvalidate = (roots: readonly string[]) => {
      roots.forEach((r) => pending.add(r));
      flushTimer ??= setTimeout(() => {
        flushTimer = null;
        const roots = [...pending];
        pending.clear();
        roots.forEach((root) => void qc.invalidateQueries({ queryKey: [root] }));
      }, 150);
    };

    let everConnected = false;
    let refreshing = false;

    const reconnectWithFreshToken = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const ok = await refreshSession();
        if (ok && !socket.connected) socket.connect();
      } finally {
        refreshing = false;
      }
    };

    socket.on('connect', () => {
      setStatus('live');
      if (everConnected) void qc.invalidateQueries(); // resync after a gap
      everConnected = true;
    });

    socket.on('disconnect', (reason) => {
      setStatus('offline');
      // "io server disconnect" = server kicked us (e.g. access token expired) → no auto-retry.
      if (reason === 'io server disconnect') void reconnectWithFreshToken();
    });

    socket.on('connect_error', (err) => {
      setStatus('offline');
      if (AUTH_ERRORS.test(err.message)) {
        socket.disconnect();
        void reconnectWithFreshToken();
      }
    });

    socket.on(SOCKET_EVENT, (evt: RealtimeEvent) => {
      if (!evt || typeof evt !== 'object' || !(evt.entity in INVALIDATION_MAP)) return;

      if (evt.entity === 'job' && evt.action === 'created' && evt.data && typeof evt.data === 'object') {
        const job = evt.data as JobSummaryDTO;
        prependToInfiniteLists<JobSummaryDTO>(
          qc,
          QK.jobs,
          job,
          (f) => (!f.status || f.status === job.status) && (f.minFit === undefined || (job.fitScore ?? 0) >= Number(f.minFit)),
        );
        if (useUi.getState().soundEnabled) playChime();
        const budget = job.jobType === 'FIXED' ? usdShort(job.budgetFixedCents ?? 0) : 'Hourly';
        toast.info(`New job: ${job.title.slice(0, 80)}`, { description: `${budget}${job.fitScore != null ? ` • ${job.fitScore}% fit` : ''}` });
        scheduleInvalidate([QK.overview]);
        return;
      }
      if (evt.entity === 'job' && evt.id) {
        // AI finished / status changed → refresh that job detail + feed rows
        scheduleInvalidate(INVALIDATION_MAP.job);
        return;
      }
      scheduleInvalidate(INVALIDATION_MAP[evt.entity]);
    });

    return () => {
      if (flushTimer) clearTimeout(flushTimer);
      socket.removeAllListeners();
      socket.disconnect();
      setStatus('offline');
    };
  }, [authed, qc]);
}
