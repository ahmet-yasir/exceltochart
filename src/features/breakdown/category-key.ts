/**
 * Re-export of the canonical `categoryKey` (lib/date-format.ts) so
 * the breakdown pivot's call site keeps a stable import path. Compare
 * mode imports the same helper for the same reason — keying must
 * agree across the two pivots or rows for the same calendar day end
 * up in distinct categories.
 */
export { categoryKey } from '@/lib/date-format';
