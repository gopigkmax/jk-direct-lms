import { NextResponse } from 'next/server'
import { jsonError } from '@/modules/shared/api'
import {
  AccessUnauthorizedError,
  ForbiddenError,
} from '@/modules/access/session'
import { AccessValidationError } from '@/modules/access/domain/access-user'
import {
  DuplicateInviteError,
  EmailLockedError,
  UserNotFoundError,
  LastSuperAdminError,
} from '@/modules/access/application/use-cases'
import {
  DuplicateRoleError,
  RoleNotFoundError,
  SystemRoleError,
  RoleInUseError,
} from '@/modules/access/application/role-use-cases'

/**
 * Map access-module errors to HTTP status codes. Shared by the admin handlers;
 * anything not listed falls through to the app-wide `jsonError`.
 */
export function toAccessErrorResponse(err: unknown): NextResponse {
  if (err instanceof AccessUnauthorizedError) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (err instanceof ForbiddenError || err instanceof SystemRoleError) {
    return NextResponse.json({ error: err.message }, { status: 403 })
  }
  if (err instanceof UserNotFoundError || err instanceof RoleNotFoundError) {
    return NextResponse.json({ error: err.message }, { status: 404 })
  }
  if (
    err instanceof DuplicateInviteError ||
    err instanceof EmailLockedError ||
    err instanceof LastSuperAdminError ||
    err instanceof DuplicateRoleError ||
    err instanceof RoleInUseError
  ) {
    return NextResponse.json({ error: err.message }, { status: 409 })
  }
  if (err instanceof AccessValidationError) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
  return jsonError(err)
}
