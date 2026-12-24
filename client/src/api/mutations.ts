import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '../components/kit/toast.tsx';
import {
  INVALIDATION_MAP,
  QK,
  type BidDTO,
  type Entity,
  type FunnelStage,
  type JobDetailDTO,
  type JobStatus,
  type JobSummaryDTO,
  type ProposalVariant,
} from '@fos/shared';
import { api, ApiError, errorMessage } from '../lib/api.ts';
import { patchInfiniteLists, restoreSnapshot, type Snapshot } from './cache.ts';

/** Invalidate everything that depends on an entity (same map the realtime layer uses). */
export function useInvalidateEntity() {
  const qc = useQueryClient();
  return (entity: Entity) =>
    Promise.all(INVALIDATION_MAP[entity].map((root) => qc.invalidateQueries({ queryKey: [root] })));
}

// ───── Job status (skip / archive / restore) — optimistic ─────
export function useJobStatus() {
  const qc = useQueryClient();
  const invalidate = useInvalidateEntity();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: JobStatus }) =>
      api.patch<JobDetailDTO>(`/jobs/${id}`, { status }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: [QK.jobs] });
      const lists = patchInfiniteLists<JobSummaryDTO>(qc, QK.jobs, (it, f) => {
        if (it.id !== id) return it;
        if (f.status && f.status !== status) return null; // no longer matches this tab
        return { ...it, status };
      });
      const prevDetail = qc.getQueryData<JobDetailDTO>([QK.job, id]);
      if (prevDetail) qc.setQueryData([QK.job, id], { ...prevDetail, status });
      return { lists, prevDetail };
    },
    onError: (e, { id }, ctx) => {
      restoreSnapshot(qc, ctx?.lists);
      if (ctx?.prevDetail) qc.setQueryData([QK.job, id], ctx.prevDetail);
      toast.error(errorMessage(e));
    },
    onSettled: () => invalidate('job'),
  });
}

// ───── Mark bid sent — idempotent (one key per click attempt) ─────
export interface CreateBidInput {
  jobLeadId: string;
  proposalVariantUsed: ProposalVariant;
  finalProposalText?: string;
  proposedRateOrBudgetCents?: number;
  baseConnectsSpent: number;
  boostedConnectsSpent?: number;
  attachedArchitectureDiagram?: boolean;
}

export function useCreateBid() {
  const invalidate = useInvalidateEntity();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: { input: CreateBidInput; idempotencyKey: string }) =>
      api.post<BidDTO>('/bids', input, { 'Idempotency-Key': idempotencyKey }),
    onSuccess: (bid) => {
      toast.success(`Bid logged — ${bid.totalConnectsSpent} Connects deducted and added to the funnel.`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'INSUFFICIENT_CONNECTS') {
        toast.error('Not enough Connects in your wallet. Top up in Money & P&L.');
      } else toast.error(errorMessage(e));
    },
    onSettled: () => Promise.all([invalidate('bid'), invalidate('job'), invalidate('wallet')]),
  });
}

// ───── Funnel stage — optimistic ─────
export function useBidStage() {
  const qc = useQueryClient();
  const invalidate = useInvalidateEntity();
  return useMutation({
    mutationFn: ({ id, funnelStage }: { id: string; funnelStage: FunnelStage }) =>
      api.patch<BidDTO>(`/bids/${id}`, { funnelStage }),
    onMutate: async ({ id, funnelStage }): Promise<{ lists: Snapshot }> => {
      await qc.cancelQueries({ queryKey: [QK.bids] });
      const lists = patchInfiniteLists<BidDTO>(qc, QK.bids, (it, f) => {
        if (it.id !== id) return it;
        if (f.stage && f.stage !== funnelStage) return null;
        return { ...it, funnelStage };
      });
      return { lists };
    },
    onError: (e, _v, ctx) => {
      restoreSnapshot(qc, ctx?.lists);
      toast.error(errorMessage(e));
    },
    onSuccess: (bid) => {
      if (bid.funnelStage === 'JOB_CANCELLED_REFUNDED' && bid.connectsRefunded > 0) {
        toast.success(`${bid.connectsRefunded} Connects refunded to your wallet.`);
      }
    },
    onSettled: () => invalidate('bid'),
  });
}

/** Generic mutation with toast + entity invalidation. */
export function useApiMutation<TVars, TRes>(
  fn: (v: TVars) => Promise<TRes>,
  opts: { entity?: Entity | Entity[]; success?: string | ((r: TRes) => string); onSuccess?: (r: TRes) => void } = {},
) {
  const invalidate = useInvalidateEntity();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(r) : opts.success);
      opts.onSuccess?.(r);
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => {
      const ents = opts.entity ? (Array.isArray(opts.entity) ? opts.entity : [opts.entity]) : [];
      return Promise.all(ents.map((e) => invalidate(e)));
    },
  });
}
