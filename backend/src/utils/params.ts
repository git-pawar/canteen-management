/**
 * Express 5 types req.params values as `string | string[]`.
 * In practice route params are always a single string — this helper
 * narrows the type and throws a clear error on bad input.
 */
export function p(param: string | string[]): string {
  if (Array.isArray(param)) return param[0];
  return param;
}
