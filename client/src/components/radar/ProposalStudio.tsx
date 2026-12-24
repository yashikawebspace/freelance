import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  Grid,
  IconButton,
  LinearProgress,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import SkipNextRounded from '@mui/icons-material/SkipNextRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import SendRounded from '@mui/icons-material/SendRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import TrackChangesRounded from '@mui/icons-material/TrackChangesRounded';
import WorkspacesRounded from '@mui/icons-material/WorkspacesRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded';
import QuizRounded from '@mui/icons-material/QuizRounded';
import TokenRounded from '@mui/icons-material/TokenRounded';
import type { JobDetailDTO, ProposalVariant } from '@fos/shared';
import { jobQuery } from '../../api/queries.ts';
import { useApiMutation, useCreateBid, useJobStatus } from '../../api/mutations.ts';
import { api, errorMessage } from '../../lib/api.ts';
import { budgetLabel, isSafeHttpUrl, usdShort, wordCount } from '../../lib/format.ts';
import { ExternalLink } from '../kit/layout.tsx';
import { FitChip, StatusChip } from '../kit/status.tsx';
import { toast } from '../kit/toast.tsx';
import { MermaidDiagram } from './MermaidDiagram.tsx';

type VariantKey = 'tech' | 'outcome' | 'short';
const VARIANTS: { key: VariantKey; label: string; hint: string; api: ProposalVariant }[] = [
  { key: 'tech', label: 'Technical', hint: 'Architecture-first, for technical founders', api: 'TECHNICAL' },
  { key: 'outcome', label: 'Outcome', hint: 'Speed & ROI, for non-technical buyers', api: 'OUTCOME' },
  { key: 'short', label: 'Short hook', hint: '60-word mobile pitch', api: 'SHORT_HOOK' },
];
const HOOK_LIMIT = 160;

function pitchFor(job: JobDetailDTO, v: VariantKey): string {
  const p = job.aiAnalysis?.proposals;
  if (!p) return '';
  return v === 'tech' ? p.technicalPitch : v === 'outcome' ? p.outcomePitch : p.shortHookPitch;
}

export function StudioSkeleton() {
  return (
    <Stack spacing={2} aria-busy="true">
      <Skeleton width="35%" />
      <Skeleton height={34} width="80%" />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Skeleton variant="rounded" height={120} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Skeleton variant="rounded" height={120} />
        </Grid>
      </Grid>
      <Skeleton variant="rounded" height={40} width={320} sx={{ maxWidth: "100%" }} />
      <Skeleton variant="rounded" height={230} />
      <Skeleton variant="rounded" height={44} />
    </Stack>
  );
}

function Panel({ icon, title, color = 'primary', children }: { icon: ReactNode; title: string; color?: 'primary' | 'secondary' | 'error' | 'info'; children: ReactNode }) {
  return (
    <Box sx={(t) => ({ height: '100%', p: 2, borderRadius: 3, border: `1px solid ${t.vars.palette.divider}`, bgcolor: t.vars.palette.background.default })}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.25, color: `${color}.main`, '& svg': { fontSize: 18 } }}>
        {icon}
        <Typography variant="overline" sx={{ lineHeight: 1.2 }}>
          {title}
        </Typography>
      </Stack>
      {children}
    </Box>
  );
}

interface Props {
  jobId: string;
  connectCostLabel: (n: number) => string;
  walletBalance: number | undefined;
  /** Shown on small screens where the studio is a drawer. */
  onClose?: () => void;
}

export function ProposalStudio({ jobId, connectCostLabel, walletBalance, onClose }: Props) {
  const { data: job, isPending, isError, error, refetch } = useQuery(jobQuery(jobId));
  const [variant, setVariant] = useState<VariantKey>('tech');
  const [text, setText] = useState('');
  // Drafts survive variant switching: key = `${jobId}:${variant}`
  const drafts = useRef(new Map<string, string>());
  // One idempotency key per bid attempt — a retried request reuses it so it can't double-spend.
  const idemKey = useRef<{ jobId: string; key: string } | null>(null);
  const createBid = useCreateBid();
  const setStatus = useJobStatus();
  const reanalyze = useApiMutation((id: string) => api.post(`/jobs/${id}/analyze`), {
    entity: 'job',
    success: 'Re-analysis queued — results stream in automatically.',
  });

  const aiReady = job?.aiStatus === 'READY' && !!job.aiAnalysis;

  // Load (or restore) the draft whenever job / variant / AI result changes.
  useEffect(() => {
    if (!job) return;
    setText(drafts.current.get(`${job.id}:${variant}`) ?? pitchFor(job, variant));
  }, [job?.id, job?.aiStatus, job?.updatedAt, variant]); // eslint-disable-line react-hooks/exhaustive-deps

  const shell = (children: ReactNode) => (
    <Card sx={{ p: { xs: 2, md: 3 }, position: 'relative' }}>
      {onClose && (
        <IconButton aria-label="Close studio" onClick={onClose} sx={{ position: 'absolute', top: 10, right: 10, zIndex: 1 }}>
          <CloseRounded />
        </IconButton>
      )}
      {children}
    </Card>
  );

  if (isPending) return shell(<StudioSkeleton />);
  if (isError || !job) {
    return shell(
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void refetch()}>Retry</Button>}>
        {errorMessage(error)}
      </Alert>,
    );
  }

  const ai = job.aiAnalysis;
  const connects = job.estimatedConnectsRequired;
  const insufficient = walletBalance !== undefined && walletBalance < connects;
  const alreadyBid = job.status === 'BID_SUBMITTED';
  const variantDef = VARIANTS.find((v) => v.key === variant)!;
  const original = pitchFor(job, variant);
  const edited = !!ai && text !== original;
  const top = ai?.matchedPortfolio?.[0];

  const onEdit = (v: string) => {
    setText(v);
    drafts.current.set(`${job.id}:${variant}`, v);
  };

  const copyAndOpen = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Proposal copied — paste it on the job page.');
    } catch {
      toast.error('Clipboard blocked by the browser. Select the text and copy manually.');
    }
    if (isSafeHttpUrl(job.jobUrl)) window.open(job.jobUrl, '_blank', 'noopener,noreferrer');
  };

  const markSent = () => {
    if (createBid.isPending) return; // hard guard against double-click spend
    if (!idemKey.current || idemKey.current.jobId !== job.id) idemKey.current = { jobId: job.id, key: crypto.randomUUID() };
    createBid.mutate(
      {
        idempotencyKey: idemKey.current.key,
        input: {
          jobLeadId: job.id,
          proposalVariantUsed: edited && text.trim().length > 0 && Math.abs(text.length - original.length) > 200 ? 'CUSTOM' : variantDef.api,
          finalProposalText: text.slice(0, 8000),
          proposedRateOrBudgetCents: ai?.suggestedBidCents || undefined,
          baseConnectsSpent: connects,
          boostedConnectsSpent: 0,
          attachedArchitectureDiagram: !!ai?.mermaidDiagramCode,
        },
      },
      {
        onSuccess: () => {
          idemKey.current = null;
        },
        onError: (e) => {
          // A definitive server answer (4xx) → next click gets a fresh key. Network errors keep the key.
          if (e && typeof e === 'object' && 'status' in e && Number((e as { status: number }).status) < 500) idemKey.current = null;
        },
      },
    );
  };

  const hook = text.slice(0, HOOK_LIMIT);
  const rest = text.slice(HOOK_LIMIT);

  return shell(
    <Stack spacing={2.5}>
      {/* ── Header ── */}
      <Box sx={{ pr: onClose ? 5 : 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.75, flexWrap: 'wrap', rowGap: 0.75 }}>
          <Typography variant="overline" color="secondary" sx={{ lineHeight: 1.4 }}>
            Proposal studio
          </Typography>
          {top && (
            <Tooltip title="Closest portfolio project found by semantic search (cosine similarity)">
              <Chip size="small" variant="outlined" color="secondary" icon={<WorkspacesRounded />} label={`${top.title} · ${top.score.toFixed(2)}`} sx={{ maxWidth: 320 }} />
            </Tooltip>
          )}
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-start' } }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h5" component="h2" sx={{ lineHeight: 1.3 }}>
              {job.title}
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 0.5, alignItems: 'center' }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }} className="tnum">
                {budgetLabel(job)}
              </Typography>
              {job.proposalsCount !== undefined && (
                <Typography variant="body2" color="text.secondary">
                  {job.proposalsCount} proposals
                </Typography>
              )}
              {job.clientInfo.country && (
                <Typography variant="body2" color="text.secondary">
                  {job.clientInfo.country}
                </Typography>
              )}
              <Typography variant="body2" component="span">
                <ExternalLink href={job.jobUrl}>Open job</ExternalLink>
              </Typography>
            </Stack>
          </Box>
          <Stack spacing={0.75} sx={{ alignItems: { sm: 'flex-end' }, flexShrink: 0 }}>
            {ai && <FitChip score={ai.fitScore} size="medium" />}
            <Typography variant="caption" color="text.secondary">
              Suggested bid{' '}
              <Box component="strong" className="tnum" sx={{ color: 'primary.main', fontSize: 14 }}>
                {ai?.suggestedBidCents ? usdShort(ai.suggestedBidCents) : '—'}
              </Box>
            </Typography>
          </Stack>
        </Stack>
      </Box>

      {/* ── AI states ── */}
      {job.aiStatus === 'PENDING' && (
        <Box aria-live="polite">
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1, color: 'secondary.main' }}>
            <AutoAwesomeRounded fontSize="small" />
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              AI is analyzing — matching your portfolio and drafting 3 pitch variants…
            </Typography>
          </Stack>
          <LinearProgress color="secondary" sx={{ mb: 2 }} />
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Skeleton variant="rounded" height={110} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Skeleton variant="rounded" height={110} />
            </Grid>
          </Grid>
        </Box>
      )}

      {job.aiStatus === 'FAILED' && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" loading={reanalyze.isPending} onClick={() => reanalyze.mutate(job.id)}>
              Retry
            </Button>
          }
        >
          AI analysis failed{job.aiError ? `: ${job.aiError}` : ''}. Re-run it, or write the pitch manually below.
        </Alert>
      )}

      {aiReady && ai && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Panel icon={<TrackChangesRounded />} title="Client pain points">
              {ai.corePainPoints.length ? (
                <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.25 }}>
                  {ai.corePainPoints.map((p, i) => (
                    <Typography component="li" variant="body2" key={i}>
                      {p}
                    </Typography>
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  None extracted
                </Typography>
              )}
            </Panel>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Panel icon={<WorkspacesRounded />} title="Matched portfolio proof" color="secondary">
              {ai.matchedPortfolio.length ? (
                <Stack spacing={1.25}>
                  {ai.matchedPortfolio.map((m) => (
                    <Box key={m.id}>
                      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {m.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" className="tnum">
                          {m.score.toFixed(2)}
                        </Typography>
                      </Stack>
                      <LinearProgress variant="determinate" color="secondary" value={Math.max(0, Math.min(100, m.score * 100))} sx={{ mt: 0.5, height: 4 }} />
                    </Box>
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No portfolio items matched yet — add projects in Portfolio.
                </Typography>
              )}
              {ai.recommendedTechStack.length > 0 && (
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1.5 }}>
                  {ai.recommendedTechStack.map((s) => (
                    <Chip key={s} size="small" label={s} variant="outlined" sx={{ height: 20, fontSize: 11 }} />
                  ))}
                </Stack>
              )}
            </Panel>
          </Grid>
          {ai.clientRedFlags.length > 0 && (
            <Grid size={{ xs: 12, md: ai.estimatedTimeline ? 7 : 12 }}>
              <Panel icon={<FlagRounded />} title="Red flags & questions to ask" color="error">
                <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.25 }}>
                  {ai.clientRedFlags.map((f, i) => (
                    <Typography component="li" variant="body2" key={i}>
                      {f}
                    </Typography>
                  ))}
                </Stack>
              </Panel>
            </Grid>
          )}
          {ai.estimatedTimeline && (
            <Grid size={{ xs: 12, md: ai.clientRedFlags.length > 0 ? 5 : 12 }}>
              <Panel icon={<ScheduleRounded />} title="Estimate" color="info">
                <Typography variant="body1" sx={{ fontWeight: 700 }}>
                  {ai.estimatedTimeline}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                  <StatusChip status={ai.urgencyLevel} />
                  <Typography variant="caption" color="text.secondary" className="tnum">
                    {ai.provider} · {ai.model} · {ai.latencyMs} ms
                  </Typography>
                </Stack>
              </Panel>
            </Grid>
          )}
        </Grid>
      )}

      {/* ── Pitch editor ── */}
      <Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }} spacing={1}>
          <Tabs value={variant} onChange={(_e, v: VariantKey) => setVariant(v)} aria-label="Proposal variant" variant="scrollable" allowScrollButtonsMobile>
            {VARIANTS.map((v) => (
              <Tab key={v.key} value={v.key} label={v.label} title={v.hint} />
            ))}
          </Tabs>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {edited && <Chip size="small" label="Edited" color="info" variant="outlined" />}
            <Chip size="small" className="tnum" color={text.length >= HOOK_LIMIT ? 'success' : 'warning'} variant="outlined" label={`${text.length} chars · ${wordCount(text)} words`} />
          </Stack>
        </Stack>
        <TextField
          multiline
          minRows={9}
          maxRows={22}
          value={text}
          onChange={(e) => onEdit(e.target.value)}
          placeholder={aiReady ? '' : 'Write or paste your proposal…'}
          slotProps={{ htmlInput: { maxLength: 8000, 'aria-label': 'Proposal text' }, input: { sx: { fontSize: 14, lineHeight: 1.65 } } }}
        />
        {text && (
          <Box sx={(t) => ({ mt: 1.5, p: 1.75, borderRadius: 3, bgcolor: `rgba(${t.vars.palette.primary.mainChannel} / 0.05)`, border: `1px dashed rgba(${t.vars.palette.primary.mainChannel} / 0.35)` })}>
            <Typography variant="overline" color="text.secondary" sx={{ display: 'block', lineHeight: 1.6 }}>
              Client inbox preview · first {HOOK_LIMIT} characters
            </Typography>
            <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
              <Box component="span" sx={{ fontWeight: 650, color: 'text.primary', bgcolor: (t) => `rgba(${t.vars.palette.primary.mainChannel} / 0.12)`, borderRadius: 0.5 }}>
                {hook}
              </Box>
              {rest && (
                <Box component="span" sx={{ color: 'text.disabled' }}>
                  {rest.slice(0, 80)}…
                </Box>
              )}
            </Typography>
          </Box>
        )}
      </Box>

      {/* ── Extras ── */}
      {aiReady && ai && (ai.screeningAnswers.length > 0 || ai.mermaidDiagramCode) && (
        <Box>
          {ai.screeningAnswers.length > 0 && (
            <Accordion disableGutters variant="outlined" sx={{ borderRadius: 3, '&:before': { display: 'none' }, mb: 1.5 }}>
              <AccordionSummary expandIcon={<ExpandMoreRounded />}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <QuizRounded fontSize="small" color="info" />
                  <Typography sx={{ fontWeight: 650 }}>Screening answers ({ai.screeningAnswers.length})</Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2} divider={<Divider flexItem />}>
                  {ai.screeningAnswers.map((qa, i) => (
                    <Box key={i}>
                      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 0.5 }}>
                        {qa.question}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                        <Typography variant="body2" sx={{ flex: 1 }}>
                          {qa.answer}
                        </Typography>
                        <Tooltip title="Copy answer">
                          <IconButton
                            size="small"
                            aria-label="Copy answer"
                            onClick={() =>
                              void navigator.clipboard
                                .writeText(qa.answer)
                                .then(() => toast.success('Answer copied'))
                                .catch(() => toast.error('Clipboard blocked by the browser'))
                            }
                          >
                            <ContentCopyRounded fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Box>
                  ))}
                </Stack>
              </AccordionDetails>
            </Accordion>
          )}
          {ai.mermaidDiagramCode && (
            <Accordion defaultExpanded disableGutters variant="outlined" sx={{ borderRadius: 3, '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ExpandMoreRounded />}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <AccountTreeRounded fontSize="small" color="secondary" />
                  <Typography sx={{ fontWeight: 650 }}>Architecture diagram to attach</Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <MermaidDiagram code={ai.mermaidDiagramCode} fileName={`architecture_${job.id.slice(-6)}.svg`} />
              </AccordionDetails>
            </Accordion>
          )}
        </Box>
      )}

      {/* ── Action bar ── */}
      <Box
        sx={(t) => ({
          position: 'sticky',
          bottom: { xs: 0, lg: 12 },
          zIndex: 2,
          mx: { xs: -2, md: -3 },
          mb: { xs: -2, md: -3 },
          px: { xs: 2, md: 3 },
          py: 2,
          borderTop: `1px solid ${t.vars.palette.divider}`,
          bgcolor: t.vars.palette.background.paper,
          borderBottomLeftRadius: 16,
          borderBottomRightRadius: 16,
        })}
      >
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: { md: 'center' } }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
            <TokenRounded fontSize="small" color="warning" />
            <Typography variant="body2" className="tnum">
              <strong>{connects} Connects</strong>{' '}
              <Box component="span" sx={{ color: 'text.secondary' }}>
                ({connectCostLabel(connects)})
              </Box>
            </Typography>
            {walletBalance !== undefined && (
              <Chip size="small" variant="outlined" color={insufficient ? 'error' : 'default'} label={`Wallet ${walletBalance}`} className="tnum" />
            )}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1, justifyContent: { md: 'flex-end' } }}>
            <Tooltip title="Re-run the AI analysis">
              <span>
                <Button color="inherit" startIcon={<RefreshRounded />} loading={reanalyze.isPending} onClick={() => reanalyze.mutate(job.id)}>
                  Re-analyze
                </Button>
              </span>
            </Tooltip>
            {job.status === 'NEW_ALERT' && (
              <Button color="inherit" startIcon={<SkipNextRounded />} onClick={() => setStatus.mutate({ id: job.id, status: 'SKIPPED' })}>
                Skip
              </Button>
            )}
            <Button variant="outlined" startIcon={<ContentCopyRounded />} onClick={() => void copyAndOpen()} disabled={!text.trim()}>
              Copy & open job
            </Button>
            <Tooltip title={insufficient ? 'Not enough Connects — top up first' : alreadyBid ? 'A bid is already logged for this job' : 'Log the bid after you submit it on the platform'}>
              <span>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={alreadyBid ? <TaskAltRounded /> : <SendRounded />}
                  loading={createBid.isPending}
                  disabled={alreadyBid || insufficient || createBid.isPending}
                  onClick={markSent}
                >
                  {alreadyBid ? 'Bid logged' : `Mark bid sent · −${connects}`}
                </Button>
              </span>
            </Tooltip>
          </Stack>
        </Stack>
      </Box>
    </Stack>,
  );
}
