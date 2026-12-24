// Development-only demo job generator so the Live Radar visibly streams new jobs
// through the REAL pipeline (dedupe → filter → persist → socket push → AI → update).
import { randomBytes } from 'node:crypto';
import type { JobIngestInput } from '@fos/shared';

const TEMPLATES: Omit<JobIngestInput, 'externalId' | 'jobUrl' | 'postedAt' | 'platform'>[] = [
  {
    title: 'Build Multi-Platform AI Content & Video Scheduling SaaS (MERN + OpenAI)',
    description:
      'Looking for an experienced full-stack MERN developer to build an AI-powered social video management tool with YouTube/Instagram/Facebook scheduling, SEO title generation, and trend analytics. We struggle with OAuth token expiration across platforms and need background video upload queues that do not block the Node event loop. Each brand account needs its own AI knowledge base for titles and hashtags. Must have BullMQ/Redis experience.',
    jobType: 'FIXED',
    budgetFixedCents: 350_000,
    proposalsCount: 4,
    estimatedConnectsRequired: 16,
    screeningQuestions: ['Describe a similar multi-platform publishing system you have built.'],
    clientInfo: { country: 'United States', paymentVerified: true, totalSpentCents: 6_200_000, hireRatePercent: 81, totalHires: 37, rating: 4.9 },
  },
  {
    title: 'Senior Node.js + React Engineer for Automated AI Security & QA Dashboard',
    description:
      'Need a strong full-stack engineer with LLM agent orchestration experience to build an automated web/app vulnerability reporting dashboard and test script generator. Agents must run black-box scans without crashing staging apps, rank vulnerabilities by severity and stream real-time progress to a React dashboard over WebSockets. Docker sandboxing required.',
    jobType: 'HOURLY',
    hourlyMinCents: 4_000,
    hourlyMaxCents: 5_500,
    proposalsCount: 9,
    estimatedConnectsRequired: 12,
    clientInfo: { country: 'United Kingdom', paymentVerified: true, totalSpentCents: 2_800_000, hireRatePercent: 68, totalHires: 19, rating: 4.8 },
  },
  {
    title: 'RAG Pipeline + Next.js Customer Portal for B2B FinTech',
    description:
      'We have hundreds of financial PDFs and need a custom MongoDB Vector Search + OpenAI assistant integrated into our existing React/Node portal. Answers must be hallucination-free with page-level citations, strict tenant isolation, and sub-2-second streaming responses in Next.js. Table extraction from multi-page PDFs is the main problem today.',
    jobType: 'FIXED',
    budgetFixedCents: 220_000,
    proposalsCount: 12,
    estimatedConnectsRequired: 16,
    clientInfo: { country: 'Canada', paymentVerified: true, totalSpentCents: 1_400_000, hireRatePercent: 55, totalHires: 11, rating: 4.7 },
  },
  {
    title: 'AI Agent Workflow Automation for Real Estate CRM (Node + LangChain)',
    description:
      'Need an engineer to automate lead qualification in our real estate CRM. AI agents should read inbound emails/WhatsApp messages, score leads, draft replies and book viewings via Google Calendar. Must integrate with our existing Express API and MongoDB. Reliability and idempotent webhooks are critical — we lose leads today when the integration times out.',
    jobType: 'FIXED',
    budgetFixedCents: 180_000,
    proposalsCount: 6,
    estimatedConnectsRequired: 14,
    clientInfo: { country: 'Australia', paymentVerified: true, totalSpentCents: 950_000, hireRatePercent: 72, totalHires: 8, rating: 5 },
  },
  {
    title: 'Optimize Slow React Dashboard + Node API (Performance Audit)',
    description:
      'Our analytics dashboard takes 9 seconds to load. Need someone to profile React re-renders, add proper data caching (React Query), optimize MongoDB aggregation queries and indexes, and reduce bundle size. Real-time updates via Socket.io should keep working. Looking for measurable before/after metrics.',
    jobType: 'HOURLY',
    hourlyMinCents: 3_500,
    hourlyMaxCents: 5_000,
    proposalsCount: 15,
    estimatedConnectsRequired: 10,
    clientInfo: { country: 'Germany', paymentVerified: true, totalSpentCents: 4_100_000, hireRatePercent: 64, totalHires: 25, rating: 4.6 },
  },
  {
    title: 'Stripe Billing + Multi-tenant SaaS Backend in TypeScript',
    description:
      'Build the subscription billing backend for our B2B SaaS: Stripe Checkout, webhooks with signature verification, usage-based metering, per-tenant RBAC and an admin dashboard in React. Must be secure and well tested. Existing stack: Node.js, Express, MongoDB, Redis.',
    jobType: 'FIXED',
    budgetFixedCents: 280_000,
    proposalsCount: 3,
    estimatedConnectsRequired: 16,
    clientInfo: { country: 'Netherlands', paymentVerified: true, totalSpentCents: 0, hireRatePercent: 0, totalHires: 0 },
  },
];

let i = 0;

export function nextDemoJob(): JobIngestInput {
  const t = TEMPLATES[i++ % TEMPLATES.length]!;
  const id = randomBytes(6).toString('hex');
  return {
    ...t,
    platform: 'UPWORK',
    externalId: `demo:${id}`,
    jobUrl: `https://www.upwork.com/jobs/~demo${id}`,
    postedAt: new Date(Date.now() - Math.floor(Math.random() * 90_000)),
  };
}

export const demoTemplates = TEMPLATES;
