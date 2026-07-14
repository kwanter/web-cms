/**
 * Type declarations for build-ledger.mjs.
 * Imported only during build when BUILD_LEDGER_PATH / NEXT_PHASE gate is set.
 */

export type SignedAttemptObservation = {
  attempt: number;
  method: string;
  path: string;
  credentialKind: string;
  timestamp: string;
  signatureFingerprint: string;
  status: "success" | "error";
  statusCode?: number;
  errorName?: string;
  elapsedMs: number;
};

export type SignedAttemptObserver = (
  observation: SignedAttemptObservation,
) => void | Promise<void>;

export function createBudgetObserver(overridePath?: string): SignedAttemptObserver;
export function recordAttempt(
  observation: SignedAttemptObservation,
  ledgerPath?: string,
): void;
export function checkBudget(config?: {
  ledgerPath?: string;
  totalBudget?: number;
  perMinuteBudget?: number;
}): { total: number; recentMinute: number };
export class BudgetExceededError extends Error {
  readonly limit: "total" | "per_minute";
  readonly total: number;
  readonly recentMinute: number;
}
