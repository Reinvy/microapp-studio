export const ACTION_ERROR_CODES = [
  'VALIDATION',
  'UNAUTHENTICATED',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'SLUG_TAKEN',
  'APP_LIMIT',
  'APP_QUOTA',
  'ACCOUNT_QUOTA',
  'INTERNAL',
] as const;

export type ActionErrorCode = (typeof ACTION_ERROR_CODES)[number];

export interface ActionIssueItem {
  code: string;
  message: string;
  path?: string;
  fieldPath?: string;
  pageId?: string;
  nodeId?: string;
  blockId?: string;
}

export interface ActionFailure {
  ok: false;
  code: ActionErrorCode;
  fieldErrors?: Record<string, string>;
  issues?: ActionIssueItem[];
}

export type ActionResult<T> = { ok: true; data: T } | ActionFailure;

export function actionOk<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function actionFail(
  code: ActionErrorCode,
  fieldErrors?: Record<string, string>,
  issues?: readonly ActionIssueItem[],
): ActionFailure {
  return {
    ok: false,
    code,
    ...(fieldErrors ? { fieldErrors } : {}),
    ...(issues && issues.length > 0 ? { issues: [...issues] } : {}),
  };
}
