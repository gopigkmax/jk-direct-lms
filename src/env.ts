import { createEnv } from '@t3-oss/env-nextjs'
import { z } from 'zod'

/**
 * Typed, validated environment. Importing this module validates `process.env`
 * and throws a clear, aggregated error if anything required is missing or
 * malformed — at boot, not deep inside a request. Add new vars here so they're
 * type-safe everywhere (`env.MY_VAR`) instead of reaching into `process.env`.
 *
 * `server` vars are never exposed to the client. `client` vars MUST be prefixed
 * `NEXT_PUBLIC_` and are inlined into the browser bundle.
 *
 * Empty strings count as UNSET (`emptyStringAsUndefined`): MetaBuilder and
 * Railway blank a variable rather than delete it, and `FOO=""` must behave like
 * no FOO — never as an invalid URL or as a "configured" optional feature.
 *
 * Optional features (storage, push, AI) are OFF until their vars are set; each
 * exposes a `…Configured()` check and the landing page's status panel shows it.
 */
export const env = createEnv({
  server: {
    DATABASE_URL: z.string().url(),
    // Optional on purpose. A MetaBuilder preview database overrides only ONE env
    // key (DATABASE_URL) with the session's Neon branch, so build sandboxes run
    // with DIRECT_URL unset — requiring it here kills `next dev` in the
    // instrumentation hook before the app ever boots. Every reader already falls
    // back to DATABASE_URL (prisma.config.ts). Production (Railway) still sets it
    // and wins.
    DIRECT_URL: z.string().url().optional(),
    CLERK_SECRET_KEY: z.string().min(1),
    // 'domain' admission mode only (src/modules/access/config.ts): first sign-in
    // from one of these comma-separated domains auto-creates a member.
    ALLOWED_EMAIL_DOMAINS: z.string().optional().default(''),
    // Access control (src/modules/access): comma-separated break-glass super
    // admins. These emails are ALWAYS admitted as super_admin and can never be
    // locked out in-app — the bootstrap floor. Empty = no floor (rely on invites).
    SUPER_ADMIN_EMAILS: z.string().optional().default(''),
    // Optional Control Plane — absent = use in-code defaults.
    CP_PROJECT_ID: z.string().optional(),
    CP_API_KEY: z.string().optional(),
    CONTROL_PLANE_URL: z.string().url().optional(),

    // ── File storage (src/modules/storage) — any S3-compatible bucket. The four
    // required ones go together; S3_ENDPOINT only for non-AWS (R2, Railway, MinIO).
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_ENDPOINT: z.string().url().optional(),

    // ── AI (src/modules/ai) — OpenAI. No key = AI features answer 503.
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_MODEL: z.string().default('gpt-5.5'),

    // ── Azure (optional) — files in Blob Storage and AI on Azure OpenAI, signed in
    // with Microsoft Entra ID (DefaultAzureCredential) — or with a key, when the
    // connection string / API key below is set (a key wins; blank = Entra ID).
    // When set, Azure is used instead of S3_* / OPENAI_API_KEY. Setup: docs/azure-setup.md.
    // The app's identity outside Azure (Railway): an app registration. The Azure SDK
    // reads these three itself; inside Azure a managed identity replaces them.
    AZURE_TENANT_ID: z.string().optional(),
    AZURE_CLIENT_ID: z.string().optional(),
    AZURE_CLIENT_SECRET: z.string().optional(),
    // Blob Storage: the account NAME (not a URL) and a private container.
    AZURE_STORAGE_ACCOUNT: z.string().regex(/^[a-z0-9]{3,24}$/, 'a storage account name: 3–24 lowercase letters/digits').optional(),
    AZURE_STORAGE_CONTAINER: z.string().default('uploads'),
    // Or the account's connection string (Portal → Access keys), as Hosteloop and
    // Fynday use: it carries the account name and key. Set = key sign-in.
    AZURE_STORAGE_CONNECTION_STRING: z.string().optional(),
    // Azure OpenAI: the resource endpoint (https://<name>.openai.azure.com) and the
    // DEPLOYMENT name, which stands in for the model name.
    AZURE_OPENAI_ENDPOINT: z.string().url().optional(),
    AZURE_OPENAI_DEPLOYMENT: z.string().optional(),
    // The Azure OpenAI resource's API key (Portal → Keys and Endpoint). Blank = Entra ID.
    AZURE_OPENAI_API_KEY: z.string().optional(),

    // ── Web push (src/modules/push). Generate the pair once per app with
    // `npx web-push generate-vapid-keys`; rotating it orphans every device's
    // subscription. SUBJECT is a contact the push services can reach.
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().default('mailto:admin@example.com'),
    // Shared secret MetaBuilder signs its notifications with (minted by the owner
    // tool `set_app_notifications`). Unset = the notify endpoint refuses all (401).
    METABUILDER_NOTIFY_SECRET: z.string().optional(),
    METABUILDER_API_URL: z.string().url().default('https://api.metabuilder.dev'),

    // ── Purchases (src/modules/purchases). Razorpay = online checkout (both
    // keys together). UPI id = the manual "pay, then send us the reference" path.
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    PAYMENT_UPI_ID: z.string().optional(),
    PAYMENT_PAYEE_NAME: z.string().optional(),

    // ── News gathering (src/modules/updates). The timer that checks the PSC and
    // news feeds calls /api/integrations/news-gather with this as a Bearer token.
    // Unset = that endpoint answers 503; staff can still "Check now" on /updates.
    NEWS_GATHER_SECRET: z.string().min(24).optional(),

    // ── Daily push reminders (src/modules/push). The reminder timer calls
    // /api/integrations/reminders every 30 minutes with this as a Bearer token.
    // Unset = that endpoint answers 503.
    REMINDER_SECRET: z.string().min(24).optional(),
  },
  client: {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
    // The MetaBuilder chat widget loads only when the builder id is set (the
    // widget throws without one). The script URL rarely needs changing.
    NEXT_PUBLIC_METABUILDER_BUILDER_ID: z.string().optional(),
    NEXT_PUBLIC_METABUILDER_CHAT_SRC: z
      .string()
      .url()
      .default('https://app.metabuilder.dev/metabuilder-chat-widget.js'),
  },
  // Next.js inlines `NEXT_PUBLIC_*` at build; they must be referenced explicitly.
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
    ALLOWED_EMAIL_DOMAINS: process.env.ALLOWED_EMAIL_DOMAINS,
    SUPER_ADMIN_EMAILS: process.env.SUPER_ADMIN_EMAILS,
    CP_PROJECT_ID: process.env.CP_PROJECT_ID,
    CP_API_KEY: process.env.CP_API_KEY,
    CONTROL_PLANE_URL: process.env.CONTROL_PLANE_URL,
    S3_BUCKET: process.env.S3_BUCKET,
    S3_REGION: process.env.S3_REGION,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    AZURE_TENANT_ID: process.env.AZURE_TENANT_ID,
    AZURE_CLIENT_ID: process.env.AZURE_CLIENT_ID,
    AZURE_CLIENT_SECRET: process.env.AZURE_CLIENT_SECRET,
    AZURE_STORAGE_ACCOUNT: process.env.AZURE_STORAGE_ACCOUNT,
    AZURE_STORAGE_CONTAINER: process.env.AZURE_STORAGE_CONTAINER,
    AZURE_STORAGE_CONNECTION_STRING: process.env.AZURE_STORAGE_CONNECTION_STRING,
    AZURE_OPENAI_ENDPOINT: process.env.AZURE_OPENAI_ENDPOINT,
    AZURE_OPENAI_DEPLOYMENT: process.env.AZURE_OPENAI_DEPLOYMENT,
    AZURE_OPENAI_API_KEY: process.env.AZURE_OPENAI_API_KEY,
    OPENAI_MODEL: process.env.OPENAI_MODEL,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
    METABUILDER_NOTIFY_SECRET: process.env.METABUILDER_NOTIFY_SECRET,
    METABUILDER_API_URL: process.env.METABUILDER_API_URL,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    PAYMENT_UPI_ID: process.env.PAYMENT_UPI_ID,
    PAYMENT_PAYEE_NAME: process.env.PAYMENT_PAYEE_NAME,
    NEWS_GATHER_SECRET: process.env.NEWS_GATHER_SECRET,
    REMINDER_SECRET: process.env.REMINDER_SECRET,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    NEXT_PUBLIC_METABUILDER_BUILDER_ID: process.env.NEXT_PUBLIC_METABUILDER_BUILDER_ID,
    NEXT_PUBLIC_METABUILDER_CHAT_SRC: process.env.NEXT_PUBLIC_METABUILDER_CHAT_SRC,
  },
  // Let CI typecheck/build/lint run without a full env (they never connect).
  skipValidation:
    !!process.env.SKIP_ENV_VALIDATION || process.env.npm_lifecycle_event === 'lint',
  emptyStringAsUndefined: true,
})
