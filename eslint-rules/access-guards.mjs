/**
 * Local ESLint plugin — the executable half of the RBAC contract.
 *
 * The access module (src/modules/access) is only as strong as the call sites that
 * use it. Two ways an agent building on top of this template quietly breaks
 * authorization:
 *
 *   1. Gating on a role STRING (`session.role === 'super_admin'`) instead of a
 *      permission. That hardcodes a role name and defeats the whole point of
 *      client-defined roles — a custom role can never satisfy `=== 'super_admin'`.
 *  *   2. Adding a new API route handler — or a server action — that reads/writes
 *      data and forgetting to call a guard, so it's reachable by anyone.
 *
 * These rules turn "please follow the contract" into "CI won't let you break it."
 * They are wired in eslint.config.mjs. Both are birth-state (app-owned): they ship
 * with a new app created from this template but are NOT force-synced onto existing,
 * diverged clients — see .templatesyncignore.
 */

const GUARD_NAMES = ['requireAccess', 'requireSuperAdmin', 'requireRealSuperAdmin', 'requirePermission']
const GUARD_RE = /\brequire(Access|SuperAdmin|RealSuperAdmin|Permission)\b/
const PUBLIC_MARKER_RE = /@public-route/

/** Is `node` a string literal (plain or a no-substitution template)? */
function isStringLiteral(node) {
  if (!node) return false
  if (node.type === 'Literal' && typeof node.value === 'string') return true
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return true
  return false
}

/**
 * Is `node` a `session.role`-style member access? Intentionally scoped to the
 * access SESSION object (identifier `session`, or one whose name ends in
 * `Session`, e.g. `accessSession`). This is the deliberate narrow target:
 *
 *   - It catches the real anti-pattern — authorization keyed off the session's
 *     role string.
 *   - It does NOT touch `message.role === 'user'` / `'assistant'` / `'system'`,
 *     which is ubiquitous and legitimate in the chat/AI apps this template spawns.
 *     A security rule that reds legitimate code gets disabled, which is worse than
 *     no rule — so this stays tight on purpose.
 */
function isSessionRoleAccess(node) {
  if (!node || node.type !== 'MemberExpression' || node.computed) return false
  if (node.property.type !== 'Identifier' || node.property.name !== 'role') return false
  const obj = node.object
  if (obj.type !== 'Identifier') return false
  return obj.name === 'session' || /Session$/.test(obj.name)
}

/** Rule 1: no authorization by role string on the session — use a permission. */
const noHardcodedRole = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow gating on the session role string (session.role === "..."). Use a permission (sessionCan / requirePermission) or the session.isSuperAdmin flag instead, so client-defined roles work.',
    },
    schema: [],
    messages: {
      sessionRoleLiteral:
        'Do not authorize by role string. Roles are client-defined data — `session.role === "{{value}}"` can never match a custom role. Use `session.isSuperAdmin`, `sessionCan(session, "resource:action")`, or `requirePermission("resource:action")`. If this is genuinely not an authorization check, add an eslint-disable-next-line with a reason.',
    },
  },
  create(context) {
    return {
      BinaryExpression(node) {
        if (!['==', '===', '!=', '!=='].includes(node.operator)) return
        const { left, right } = node
        const roleSide = isSessionRoleAccess(left)
          ? left
          : isSessionRoleAccess(right)
            ? right
            : null
        if (!roleSide) return
        const litSide = roleSide === left ? right : left
        if (!isStringLiteral(litSide)) return
        const value =
          litSide.type === 'Literal' ? litSide.value : litSide.quasis[0].value.cooked
        context.report({ node, messageId: 'sessionRoleLiteral', data: { value } })
      },
    }
  },
}

/**
 * Rule 2: every exported HTTP handler in an API route must call an access guard
 * (or the file opts out).
 *
 * Checked PER HANDLER: each exported GET/POST/PUT/PATCH/DELETE/… must call
 * requireAccess / requirePermission / requireSuperAdmin in its own body. A
 * file-level check would let a new unguarded POST ride along on a file whose GET
 * is guarded — the most likely way a route quietly goes public.
 *
 * HONEST SCOPE: it looks for the guard in the handler's own body, so a handler
 * that delegates its check to a helper reads as unguarded. That is deliberate —
 * "the check is somewhere down the call graph" is exactly what a reviewer can't
 * verify at a glance. Genuinely public routes (health probes, signature-verified
 * webhooks) opt the whole file out with a `// @public-route: <reason>` comment.
 */
const HTTP_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])

const requireRouteGuard = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require every exported API route handler to call an access guard, or the file to opt out with a @public-route comment.',
    },
    schema: [],
    messages: {
      missingGuard:
        'The {{method}} handler calls no access guard. Start it with requireAccess(), requirePermission("resource:action"), or requireSuperAdmin() before touching data. If the route is intentionally public (health probe, signature-verified webhook), add a `// @public-route: <reason>` comment to the file.',
    },
  },
  create(context) {
    const source = context.sourceCode
    const filePublic = () => source.getAllComments().some((c) => PUBLIC_MARKER_RE.test(c.value))
    function check(fn, idNode) {
      if (!fn?.body || !HTTP_METHODS.has(idNode?.name)) return
      if (GUARD_RE.test(source.getText(fn.body))) return
      if (filePublic()) return
      context.report({ node: idNode, messageId: 'missingGuard', data: { method: idNode.name } })
    }
    return {
      ExportNamedDeclaration(node) {
        const decl = node.declaration
        if (!decl) return
        if (decl.type === 'FunctionDeclaration') return check(decl, decl.id)
        if (decl.type === 'VariableDeclaration') {
          for (const d of decl.declarations) {
            const init = d.init
            if (init && (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression')) {
              check(init, d.id)
            }
          }
        }
      },
    }
  },
}

/**
 * Rule 3: every server action must call an access guard.
 *
 * Server actions are POST endpoints wearing a function's clothes. Next compiles
 * each exported function in a `'use server'` module (and every function carrying
 * its own `'use server'`) into an endpoint the browser can call directly with
 * arbitrary arguments — so an unguarded action is exactly as exposed as an
 * unguarded API route, minus the file that would make you notice.
 *
 * Checked PER FUNCTION, in the function's own body (same honest scope as rule 2).
 * Keep the guard at the top of the action, or opt out with
 * `// @public-action: <reason>` above it.
 */
const PUBLIC_ACTION_RE = /@public-action/

/** Does this node's directive prologue contain 'use server'? */
function hasUseServer(node) {
  const body = node?.body
  if (!Array.isArray(body)) return false
  return body.some(
    (s) =>
      s.type === 'ExpressionStatement' &&
      isStringLiteral(s.expression) &&
      (s.expression.value ?? s.expression.quasis?.[0]?.value?.cooked) === 'use server',
  )
}

/** The function a declaration declares, if it declares exactly one. */
function declaredFunction(node) {
  if (!node) return null
  if (node.type === 'FunctionDeclaration') return node
  if (node.type === 'VariableDeclaration') {
    const init = node.declarations[0]?.init
    if (init && (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression')) {
      return init
    }
  }
  return null
}

const requireActionGuard = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require every server action to call an access guard, or opt out with a @public-action comment.',
    },
    schema: [],
    messages: {
      missingGuard:
        'This server action calls no access guard. Next exposes it as a POST endpoint the browser can call with arbitrary arguments, so it is reachable by anyone. Start it with requirePermission("resource:action"), requireAccess(), or requireSuperAdmin(). If it is intentionally unauthenticated, add a `// @public-action: <reason>` comment.',
    },
  },
  create(context) {
    const source = context.sourceCode
    let moduleIsServer = false

    // `anchor` is where an opt-out comment is written (above `export`); the
    // report goes on the function's name so the whole body isn't underlined.
    function check(fn, reportNode, anchor) {
      if (!fn?.body) return
      if (!moduleIsServer && !hasUseServer(fn.body)) return
      if (GUARD_RE.test(source.getText(fn.body))) return
      const [bodyStart, bodyEnd] = fn.body.range
      const optedOut = [
        ...source.getCommentsBefore(anchor),
        ...source.getAllComments().filter((c) => c.range[0] >= bodyStart && c.range[1] <= bodyEnd),
      ].some((c) => PUBLIC_ACTION_RE.test(c.value))
      if (optedOut) return
      context.report({ node: reportNode, messageId: 'missingGuard' })
    }

    return {
      Program(node) {
        moduleIsServer = hasUseServer(node)
      },
      ExportNamedDeclaration(node) {
        const fn = declaredFunction(node.declaration)
        if (!fn) return
        const named = node.declaration.id ?? node.declaration.declarations?.[0]?.id
        check(fn, named ?? node, node)
      },
      ExportDefaultDeclaration(node) {
        const fn = declaredFunction(node.declaration) ?? node.declaration
        if (fn.type !== 'FunctionDeclaration' && fn.type !== 'ArrowFunctionExpression') return
        check(fn, node, node)
      },
      // Inline actions: a non-exported function with its own directive, passed
      // to a form's `action={...}`.
      FunctionDeclaration(node) {
        if (node.parent?.type?.startsWith('Export')) return
        if (!hasUseServer(node.body)) return
        check(node, node.id ?? node, node)
      },
    }
  },
}

const plugin = {
  meta: { name: 'access-guards', version: '1.0.0' },
  rules: {
    'no-hardcoded-role': noHardcodedRole,
    'require-route-guard': requireRouteGuard,
    'require-action-guard': requireActionGuard,
  },
}

export default plugin
export { GUARD_NAMES }
