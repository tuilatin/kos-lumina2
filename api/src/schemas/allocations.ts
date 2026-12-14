import { z } from 'zod';
import { optionalIsoDate, optionalNumber, optionalString, requiredString } from './common';

export const createAllocationSchema = z.object({
  employeeId: requiredString(20),
  projectId: requiredString(20),
  startDate: optionalIsoDate,
  endDate: optionalIsoDate,
  planMd: optionalNumber,
  spentMd: optionalNumber,
  role: optionalString(50),
});

export const updateAllocationSchema = z
  .object({
    startDate: optionalIsoDate,
    endDate: optionalIsoDate,
    planMd: optionalNumber,
    spentMd: optionalNumber,
    role: optionalString(50),
    workload: optionalNumber,
    bookingStatus: optionalString(50),
    note: optionalString(500),
  })
  .partial();

const claimPercent = z.number().finite().min(0).max(100)
  .refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8, 'Use at most two decimal places').nullable().optional();

export const createClaimSchema = z.object({
  employeeId: requiredString(20),
  projectId: optionalString(20),
  assignedReviewerId: requiredString(20),
  planStart: optionalIsoDate,
  planEnd: optionalIsoDate,
  claimStart: optionalIsoDate,
  claimEnd: optionalIsoDate,
  planWorkload: claimPercent,
  claimWorkload: claimPercent,
  // Deprecated aliases carry raw percentage values, never MD conversion.
  startDate: optionalIsoDate,
  endDate: optionalIsoDate,
  requestMd: claimPercent,
  role: optionalString(50),
  note: optionalString(500),
}).strict().superRefine((input, ctx) => {
  for (const [canonical, alias] of [['claimStart', 'startDate'], ['claimEnd', 'endDate'], ['claimWorkload', 'requestMd']] as const) {
    if (Object.hasOwn(input, canonical) && Object.hasOwn(input, alias)) {
      const first = input[canonical]; const second = input[alias];
      const same = first == null || second == null ? first === second
        : canonical === 'claimWorkload' ? first === second : Date.parse(String(first)) === Date.parse(String(second));
      if (!same) ctx.addIssue({ code: 'custom', path: [canonical], message: `Conflicts with ${alias}` });
    }
  }
  const claimStart = input.claimStart !== undefined ? input.claimStart : input.startDate;
  const claimEnd = input.claimEnd !== undefined ? input.claimEnd : input.endDate;
  for (const [start, end, field] of [[claimStart, claimEnd, 'claimEnd'], [input.planStart, input.planEnd, 'planEnd']] as const) {
    if (start && end && Date.parse(end) < Date.parse(start)) ctx.addIssue({ code: 'custom', path: [field], message: 'End must not precede start' });
  }
}).transform(({ startDate, endDate, requestMd, ...input }) => ({
  ...input,
  claimStart: input.claimStart !== undefined ? input.claimStart : startDate,
  claimEnd: input.claimEnd !== undefined ? input.claimEnd : endDate,
  claimWorkload: input.claimWorkload !== undefined ? input.claimWorkload : requestMd,
}));

export const reviewClaimSchema = z.object({
  status: z.string().trim().toLowerCase().pipe(z.enum(['approved', 'rejected']))
    .transform(value => value === 'approved' ? 'Approved' as const : 'Rejected' as const),
  approvalNote: optionalString(500),
});

export type CreateAllocationInput = z.infer<typeof createAllocationSchema>;
export type UpdateAllocationInput = z.infer<typeof updateAllocationSchema>;
export type CreateClaimInput = Omit<z.infer<typeof createClaimSchema>, 'claimStart' | 'claimEnd' | 'claimWorkload'> & {
  claimStart?: string | null | undefined; claimEnd?: string | null | undefined; claimWorkload?: number | null | undefined;
};
