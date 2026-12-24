import type { ExpenseCategory, PaymentChannel } from '@fos/shared';

export const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  PLATFORM_CONNECTS_PURCHASE: 'Connects purchase',
  PLATFORM_MEMBERSHIP: 'Platform membership',
  AI_AND_SAAS_TOOLS: 'AI & SaaS tools',
  CLOUD_INFRASTRUCTURE: 'Cloud infrastructure',
  HARDWARE_AND_OFFICE: 'Hardware & office',
  SUBCONTRACTOR_PAYOUT: 'Subcontractor payout',
  CA_AND_LEGAL_FEES: 'CA & legal fees',
};

export const CHANNEL_LABEL: Record<PaymentChannel, string> = {
  UPWORK_ESCROW: 'Upwork escrow',
  DIRECT_WIRE_SWIFT: 'Direct wire (SWIFT)',
  WISE: 'Wise',
  PAYONEER: 'Payoneer',
  STRIPE: 'Stripe',
};
