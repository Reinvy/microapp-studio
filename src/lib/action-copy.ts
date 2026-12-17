import { copy } from './copy';
import type { ActionErrorCode } from './errors';

export function actionErrorMessage(code: ActionErrorCode): string {
  switch (code) {
    case 'VALIDATION':
      return copy.errors.action.VALIDATION;
    case 'UNAUTHENTICATED':
      return copy.errors.action.UNAUTHENTICATED;
    case 'NOT_FOUND':
      return copy.errors.action.NOT_FOUND;
    case 'CONFLICT':
      return copy.errors.action.CONFLICT;
    case 'RATE_LIMITED':
      return copy.errors.action.RATE_LIMITED;
    case 'SLUG_TAKEN':
      return copy.errors.action.SLUG_TAKEN;
    case 'APP_LIMIT':
      return copy.errors.action.APP_LIMIT;
    case 'APP_QUOTA':
      return copy.errors.action.APP_QUOTA;
    case 'ACCOUNT_QUOTA':
      return copy.errors.action.ACCOUNT_QUOTA;
    case 'INTERNAL':
      return copy.errors.action.INTERNAL;
    default:
      return copy.actionFallback;
  }
}
