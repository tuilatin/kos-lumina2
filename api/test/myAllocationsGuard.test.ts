/**
 * myAllocationsHandler — allocClaim cap + allocClaimTotal guard.
 *
 * Source-level assertions verifying that when ?page= is absent:
 *   1. allocClaims include has `take: config.allocationClaimDefaultCap` cap
 *   2. allocClaimTotal is always computed (not conditional)
 *   3. Response always includes allocClaimTotal as direct property
 */

import fs from 'fs';
import path from 'path';

const SOURCE_PATH = path.resolve(__dirname, '../src/routes/allocations.ts');
const source = fs.readFileSync(SOURCE_PATH, 'utf-8');
const lines: string[] = source.split('\n');

describe('allocClaims: unbounded load guard', () => {
  it('has take: config.allocationClaimDefaultCap in the unbounded (no page) branch', () => {
    const allocClaimsIdx = lines.findIndex((l) => l.trim().startsWith('allocClaims:'));
    expect(allocClaimsIdx).toBeGreaterThanOrEqual(0);

    let block = '';
    for (let i = allocClaimsIdx; i < lines.length; i++) {
      const line = lines[i] as string;
      block += line + '\n';
      if (line.trim() === '}' || line.trim() === '},') break;
    }

    expect(block).toContain('take: config.allocationClaimDefaultCap');
  });
});

describe('allocClaimTotal: always present', () => {
  it('computes allocClaimTotal unconditionally', () => {
    const assignIdx = lines.findIndex((l) =>
      l.trim().startsWith('const allocClaimTotal') && l.includes('await'),
    );
    expect(assignIdx).toBeGreaterThanOrEqual(0);

    const indent = (lines[assignIdx] as string).search(/\S/);
    const beforeLines = lines.slice(Math.max(0, assignIdx - 8), assignIdx);
    const beforeIndented = beforeLines.filter(
      (l) => l.trim() && l.search(/\S/) >= indent,
    );
    expect(beforeIndented.some((l) => l.includes('page ?') || l.includes('if (page)'))).toBe(false);
  });

  it('includes allocClaimTotal as direct property in response', () => {
    const fetchedAtIdx = lines.findIndex((l) => l.trim().startsWith('fetchedAt:'));
    expect(fetchedAtIdx).toBeGreaterThanOrEqual(0);

    let responseBlock = '';
    for (let i = fetchedAtIdx; i < lines.length; i++) {
      const line = lines[i] as string;
      responseBlock += line + '\n';
      if (line.includes('});') && responseBlock.match(/allocClaimTotal/)) break;
    }

    expect(responseBlock).toMatch(/^\s+allocClaimTotal,/m);
  });
});
