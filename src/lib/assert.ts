/**
 * Invariant assertion: narrows a condition and throws with a message if false.
 * Use at boundaries where TypeScript cannot prove a precondition.
 */
export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Invariant failed: ${message}`);
  }
}

/**
 * Narrows an unknown value to a non-nullish one, throwing otherwise.
 */
export function assertDefined<T>(
  value: T | null | undefined,
  message: string,
): T {
  if (value === null || value === undefined) {
    throw new Error(`Invariant failed: ${message}`);
  }
  return value;
}
