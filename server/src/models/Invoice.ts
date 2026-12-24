import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { INVOICE_STATUSES, INVOICE_TYPES, PAYMENT_CHANNELS } from '@fos/shared';

const InvoiceSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    invoiceNumber: { type: String, required: true },
    invoiceType: { type: String, enum: INVOICE_TYPES, required: true },
    linkedProformaId: { type: Schema.Types.ObjectId, ref: 'Invoice' },
    linkedFinalId: { type: Schema.Types.ObjectId, ref: 'Invoice' },
    contractId: { type: Schema.Types.ObjectId, ref: 'ClientContract', required: true },
    milestoneId: { type: Schema.Types.ObjectId },
    // Snapshot of contract/client/exporter at issue time — an issued invoice is a legal
    // document and must not change if the contract or settings change later.
    contractCode: { type: String, required: true },
    channel: { type: String, enum: PAYMENT_CHANNELS, required: true },
    projectTitle: { type: String, required: true },
    client: {
      name: { type: String, required: true },
      companyName: String,
      email: String,
      country: { type: String, required: true },
      billingAddress: String,
      taxIdOrEin: String,
    },
    exporterDetails: {
      legalName: String,
      tradeName: String,
      address: String,
      gstin: String,
      lutReferenceNumber: String,
      panNumber: String,
      sacCode: String,
      bankName: String,
      accountNumberEnc: String,
      ifscCode: String,
      swiftCode: String,
      achRoutingNumber: String,
      wiseOrPayoneerEmail: String,
    },
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    validUntil: Date,
    paidDate: Date,
    lineItems: [
      {
        _id: false,
        description: { type: String, required: true },
        sacCode: { type: String, required: true },
        quantity: { type: Number, required: true },
        unitPriceCents: { type: Number, required: true },
        totalCents: { type: Number, required: true },
      },
    ],
    subtotalCents: { type: Number, required: true },
    discountCents: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    grossTotalCents: { type: Number, required: true },
    platformServiceFeeCents: { type: Number, default: 0 },
    paymentGatewayFeeCents: { type: Number, default: 0 },
    netDisbursedCents: Number,
    fxRateReferenceINR: { type: Number, required: true },
    fxRateRealizedBankINR: Number,
    fxLossSpreadPaise: Number,
    finalCreditedPaise: Number,
    fircDocumentUrl: String,
    notes: String,
    status: { type: String, enum: INVOICE_STATUSES, default: 'DRAFT' },
  },
  { timestamps: true },
);
InvoiceSchema.index({ ownerId: 1, invoiceNumber: 1 }, { unique: true });
InvoiceSchema.index({ ownerId: 1, _id: -1 });
InvoiceSchema.index({ ownerId: 1, invoiceType: 1, status: 1, _id: -1 });
InvoiceSchema.index({ ownerId: 1, contractId: 1 });
InvoiceSchema.index({ ownerId: 1, status: 1, paidDate: -1 });

export type InvoiceDoc = InferSchemaType<typeof InvoiceSchema> & { _id: Types.ObjectId };
export const Invoice = model('Invoice', InvoiceSchema);
