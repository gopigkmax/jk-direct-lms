# Switching to the Clerk production instance

Clerk ids (`user_…`) differ between a development and a production instance.
The app binds a person to Clerk only on first sign-in, by email, and only while
`app_user.clerk_user_id` is null (`resolveAccess` in
`src/modules/access/application/use-cases.ts`). So after the keys change, rows
still holding development ids are never re-bound. Clear them at cutover.

## 1. In Clerk (production instance)

1. Create the production instance and configure it (domain, Google sign-in
   with your own OAuth credentials, email code).
2. JWT templates → New: name `metabuilder`, lifetime 60, claims
   `{"aud":"metabuilder-widget","email":"{{user.primary_email_address}}","email_verified":"{{user.email_verified}}"}`.
3. Copy the `pk_live_…` and `sk_live_…` keys.

## 2. In Railway (Variables)

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` = `pk_live_…`
- `CLERK_SECRET_KEY` = `sk_live_…`
- Keep `SUPER_ADMIN_EMAILS` set so you can always get in.

`NEXT_PUBLIC_*` is baked in at build time, so redeploy (rebuild), don't just restart.

## 3. Re-link people (run once, right after the deploy)

```sql
UPDATE app_user SET clerk_user_id = NULL WHERE clerk_user_id IS NOT NULL;
```

Check the actual column name in `prisma/schema.prisma` (`@map`) first. Roles,
active state and activity history are untouched; each person is re-bound to
their new Clerk id on their next sign-in, by email. Super admins in
`SUPER_ADMIN_EMAILS` get in either way.

Push subscriptions belong to `app_user.id`, so they survive.

## 4. MetaBuilder chat

On the MetaBuilder builder, set `host_sso_issuer` to the production Clerk
Frontend API origin (`https://clerk.<domain>`). GET the inapp-chat config
first and send everything back on PUT, or the chat is switched off.

## 5. Verify

Sign in as a super admin, then as a normal student; confirm `/admin` People
shows everyone as bound after they sign in.
