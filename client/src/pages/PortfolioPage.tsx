import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import LanguageRounded from '@mui/icons-material/LanguageRounded';
import CodeRounded from '@mui/icons-material/CodeRounded';
import SmartDisplayRounded from '@mui/icons-material/SmartDisplayRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import TextFieldsRounded from '@mui/icons-material/TextFieldsRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import WorkspacesRounded from '@mui/icons-material/WorkspacesRounded';
import {
  PORTFOLIO_CATEGORIES,
  portfolioCreateSchema,
  portfolioUpdateSchema,
  type PortfolioCategory,
  type PortfolioItemDTO,
} from '@fos/shared';
import { portfolioQuery } from '../api/queries.ts';
import { useApiMutation } from '../api/mutations.ts';
import { api, errorMessage } from '../lib/api.ts';
import { optStr, serverFieldErrors, validate, type FieldErrors } from '../lib/forms.ts';
import { formatDate, isSafeHttpUrl } from '../lib/format.ts';
import { EmptyState, PageHeader } from '../components/kit/layout.tsx';
import { ConfirmDialog, FormDialog } from '../components/kit/dialogs.tsx';

const CATEGORY_LABEL: Record<PortfolioCategory, string> = {
  MERN_SAAS: 'MERN SaaS',
  AI_AGENTS: 'AI agents',
  RAG_LLM: 'RAG / LLM',
  FULL_STACK: 'Full stack',
  API_INTEGRATION: 'API integration',
};

const STACK_SUGGESTIONS = [
  'React', 'Next.js', 'Node.js', 'Express', 'TypeScript', 'MongoDB', 'PostgreSQL', 'Redis', 'BullMQ', 'GraphQL',
  'OpenAI', 'Gemini', 'Groq', 'LangChain', 'RAG', 'Vector Search', 'Docker', 'AWS', 'Stripe', 'Socket.io', 'Tailwind', 'Python',
];

const init = (p?: PortfolioItemDTO) => ({
  title: p?.title ?? '',
  category: (p?.category ?? 'MERN_SAAS') as PortfolioCategory,
  techStack: p?.techStack ?? ([] as string[]),
  problemSolved: p?.problemSolved ?? '',
  architectureHighlights: p?.architectureHighlights ?? '',
  metricsAchieved: p?.metricsAchieved ?? '',
  liveUrl: p?.liveUrl ?? '',
  githubUrl: p?.githubUrl ?? '',
  loomDemoUrl: p?.loomDemoUrl ?? '',
});

function PortfolioDialog({ open, onClose, item }: { open: boolean; onClose: () => void; item?: PortfolioItemDTO }) {
  const [f, setF] = useState(() => init(item));
  const [errors, setErrors] = useState<FieldErrors>({});
  useEffect(() => {
    if (open) {
      setF(init(item));
      setErrors({});
    }
  }, [open, item]);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((s) => ({ ...s, [k]: v }));

  const save = useApiMutation(
    (body: unknown) => (item ? api.patch<PortfolioItemDTO>(`/portfolio/${item.id}`, body) : api.post<PortfolioItemDTO>('/portfolio', body)),
    { entity: 'portfolio', success: item ? 'Project updated — refreshing its AI embedding' : 'Project added to your knowledge base', onSuccess: onClose },
  );

  const submit = () => {
    const body = {
      title: f.title,
      category: f.category,
      techStack: f.techStack.map((t) => t.trim()).filter(Boolean),
      problemSolved: f.problemSolved,
      architectureHighlights: f.architectureHighlights,
      metricsAchieved: optStr(f.metricsAchieved),
      liveUrl: f.liveUrl.trim(),
      githubUrl: f.githubUrl.trim(),
      loomDemoUrl: f.loomDemoUrl.trim(),
    };
    const v = validate(item ? portfolioUpdateSchema : portfolioCreateSchema, body);
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    save.mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };

  const err = (k: string) => ({ error: !!errors[k], helperText: errors[k] });

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      title={item ? 'Edit project' : 'Add a portfolio project'}
      description="The AI matches new jobs against these projects and cites the closest one as proof in every proposal."
      submitLabel={item ? 'Save changes' : 'Add project'}
      onSubmit={submit}
      submitting={save.isPending}
      error={errors._form}
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 8 }}>
          <TextField label="Project title" autoFocus value={f.title} onChange={(e) => set('title', e.target.value)} {...err('title')} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField select label="Category" value={f.category} onChange={(e) => set('category', e.target.value as PortfolioCategory)} {...err('category')}>
            {PORTFOLIO_CATEGORIES.map((c) => (
              <MenuItem key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={12}>
          <Autocomplete
            multiple
            freeSolo
            options={STACK_SUGGESTIONS}
            value={f.techStack}
            onChange={(_e, v) => set('techStack', v.map(String).slice(0, 30))}
            renderValue={(value, getItemProps) =>
              value.map((option, index) => {
                const { key, ...itemProps } = getItemProps({ index });
                return <Chip key={key} size="small" label={option} {...itemProps} />;
              })
            }
            renderInput={(params) => (
              <TextField {...params} label="Tech stack" placeholder={f.techStack.length ? '' : 'Type and press Enter'} {...err('techStack')} />
            )}
          />
        </Grid>
        <Grid size={12}>
          <TextField label="Problem solved" multiline minRows={3} value={f.problemSolved} onChange={(e) => set('problemSolved', e.target.value)} {...err('problemSolved')} />
        </Grid>
        <Grid size={12}>
          <TextField
            label="Architecture highlights"
            multiline
            minRows={3}
            value={f.architectureHighlights}
            onChange={(e) => set('architectureHighlights', e.target.value)}
            {...err('architectureHighlights')}
          />
        </Grid>
        <Grid size={12}>
          <TextField
            label="Measurable results"
            placeholder="e.g. Cut load time from 9s to 1.2s; 10k jobs/day"
            value={f.metricsAchieved}
            onChange={(e) => set('metricsAchieved', e.target.value)}
            {...err('metricsAchieved')}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField label="Live URL" type="url" value={f.liveUrl} onChange={(e) => set('liveUrl', e.target.value)} {...err('liveUrl')} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField label="GitHub URL" type="url" value={f.githubUrl} onChange={(e) => set('githubUrl', e.target.value)} {...err('githubUrl')} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField label="Video demo URL" type="url" value={f.loomDemoUrl} onChange={(e) => set('loomDemoUrl', e.target.value)} {...err('loomDemoUrl')} />
        </Grid>
      </Grid>
    </FormDialog>
  );
}

function LinkButton({ href, label, icon }: { href?: string; label: string; icon: ReactNode }) {
  if (!isSafeHttpUrl(href)) return null;
  return (
    <Tooltip title={label}>
      <IconButton size="small" component="a" href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
        {icon}
      </IconButton>
    </Tooltip>
  );
}

const ProjectCard = memo(function ProjectCard({
  p,
  onEdit,
  onDelete,
}: {
  p: PortfolioItemDTO;
  onEdit: (p: PortfolioItemDTO) => void;
  onDelete: (p: PortfolioItemDTO) => void;
}) {
  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', transition: 'box-shadow .2s, transform .2s', '&:hover': { boxShadow: 4, transform: 'translateY(-2px)' } }}>
      <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Chip size="small" color="primary" variant="outlined" label={CATEGORY_LABEL[p.category] ?? p.category} />
          <Tooltip title={p.hasEmbedding ? 'Semantic embedding stored — matched by meaning' : 'No embedding yet — matched by keywords (add a Gemini key)'}>
            <Chip
              size="small"
              icon={p.hasEmbedding ? <AutoAwesomeRounded /> : <TextFieldsRounded />}
              label={p.hasEmbedding ? 'AI-ready' : 'Keywords only'}
              color={p.hasEmbedding ? 'secondary' : 'default'}
              variant={p.hasEmbedding ? 'filled' : 'outlined'}
              sx={{ '& .MuiChip-icon': { fontSize: 14 } }}
            />
          </Tooltip>
        </Stack>
        <Typography variant="h6" component="h3">
          {p.title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {p.problemSolved}
        </Typography>
        {p.metricsAchieved && (
          <Stack direction="row" spacing={1} sx={(t) => ({ alignItems: 'flex-start', p: 1.25, borderRadius: 2, bgcolor: `rgba(${t.vars.palette.success.mainChannel} / 0.08)` })}>
            <TrendingUpRounded fontSize="small" color="success" />
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {p.metricsAchieved}
            </Typography>
          </Stack>
        )}
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 'auto' }}>
          {p.techStack.slice(0, 8).map((t) => (
            <Chip key={t} size="small" label={t} sx={(th) => ({ bgcolor: th.vars.palette.action.hover })} />
          ))}
          {p.techStack.length > 8 && <Chip size="small" variant="outlined" label={`+${p.techStack.length - 8}`} />}
        </Stack>
      </CardContent>
      <Divider />
      <CardActions sx={{ px: 2, justifyContent: 'space-between' }}>
        <Stack direction="row">
          <LinkButton href={p.liveUrl} label="Open live site" icon={<LanguageRounded fontSize="small" />} />
          <LinkButton href={p.githubUrl} label="Open source code" icon={<CodeRounded fontSize="small" />} />
          <LinkButton href={p.loomDemoUrl} label="Watch demo" icon={<SmartDisplayRounded fontSize="small" />} />
        </Stack>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <Typography variant="caption" color="text.disabled" sx={{ mr: 0.5 }}>
            {formatDate(p.updatedAt)}
          </Typography>
          <Tooltip title="Edit">
            <IconButton size="small" aria-label={`Edit ${p.title}`} onClick={() => onEdit(p)}>
              <EditRounded fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton size="small" aria-label={`Delete ${p.title}`} onClick={() => onDelete(p)} sx={{ '&:hover': { color: 'error.main' } }}>
              <DeleteOutlineRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </CardActions>
    </Card>
  );
});

export default function PortfolioPage() {
  const [params, setParams] = useSearchParams();
  const { data, isPending, isError, error, refetch } = useQuery(portfolioQuery());
  const [dialog, setDialog] = useState<{ open: boolean; item?: PortfolioItemDTO }>({ open: false });
  const [toDelete, setToDelete] = useState<PortfolioItemDTO | null>(null);
  const [filter, setFilter] = useState<PortfolioCategory | 'ALL'>('ALL');
  const del = useApiMutation((id: string) => api.del(`/portfolio/${id}`), {
    entity: 'portfolio',
    success: 'Project removed',
    onSuccess: () => setToDelete(null),
  });

  // Deep link: /portfolio?new=1
  const newParam = params.get('new');
  useEffect(() => {
    if (!newParam) return;
    if (newParam === '1') setDialog({ open: true });
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.delete('new');
        return n;
      },
      { replace: true },
    );
  }, [newParam, setParams]);

  const items = useMemo(() => (data ?? []).filter((p) => filter === 'ALL' || p.category === filter), [data, filter]);
  const embedded = (data ?? []).filter((p) => p.hasEmbedding).length;
  const usedCategories = useMemo(() => PORTFOLIO_CATEGORIES.filter((c) => (data ?? []).some((p) => p.category === c)), [data]);

  return (
    <Box>
      <PageHeader
        eyebrow="Workspace"
        title="Portfolio"
        subtitle="Your best projects. New jobs are matched against them so every proposal cites concrete, relevant proof."
        actions={
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialog({ open: true })}>
            Add project
          </Button>
        }
      />

      {isPending ? (
        <Grid container spacing={2.5}>
          {Array.from({ length: 6 }, (_, i) => (
            <Grid key={i} size={{ xs: 12, md: 6, xl: 4 }}>
              <Skeleton variant="rounded" height={300} />
            </Grid>
          ))}
        </Grid>
      ) : isError ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void refetch()}>
              Retry
            </Button>
          }
        >
          Could not load your portfolio — {errorMessage(error)}
        </Alert>
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<WorkspacesRounded />}
            title="Add your first project"
            body="Add your 4–6 strongest projects with the problem solved, stack and measurable results. The AI uses them as proof in every pitch."
            action={
              <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialog({ open: true })}>
                Add project
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2.5, justifyContent: 'space-between', alignItems: { md: 'center' } }}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }} role="group" aria-label="Filter by category">
              <Chip label={`All · ${data.length}`} color={filter === 'ALL' ? 'primary' : 'default'} variant={filter === 'ALL' ? 'filled' : 'outlined'} onClick={() => setFilter('ALL')} />
              {usedCategories.map((c) => (
                <Chip
                  key={c}
                  label={`${CATEGORY_LABEL[c]} · ${data.filter((p) => p.category === c).length}`}
                  color={filter === c ? 'primary' : 'default'}
                  variant={filter === c ? 'filled' : 'outlined'}
                  onClick={() => setFilter(c)}
                />
              ))}
            </Stack>
            <Typography variant="body2" color="text.secondary">
              <b>{embedded}</b> of {data.length} projects AI-ready for semantic matching
            </Typography>
          </Stack>
          {embedded < data.length && (
            <Alert severity="info" variant="outlined" sx={{ mb: 2.5 }}>
              Some projects have no semantic embedding yet, so they are matched by keywords. Embeddings are created automatically when a Gemini key is configured.
            </Alert>
          )}
          <Grid container spacing={2.5}>
            {items.map((p) => (
              <Grid key={p.id} size={{ xs: 12, md: 6, xl: 4 }}>
                <ProjectCard p={p} onEdit={(item) => setDialog({ open: true, item })} onDelete={setToDelete} />
              </Grid>
            ))}
          </Grid>
        </>
      )}

      <PortfolioDialog open={dialog.open} item={dialog.item} onClose={() => setDialog({ open: false })} />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
        loading={del.isPending}
        title="Remove this project?"
        body={toDelete ? `"${toDelete.title}" will no longer be matched against new jobs or cited in proposals.` : null}
        confirmLabel="Remove"
        danger
      />
    </Box>
  );
}
