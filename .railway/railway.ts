import { defineRailway, github, project, service } from "railway/iac";

/*
 * Railway deployment config (Infrastructure as Code). Replaces railway.toml, which Railway retired.
 * One service: the Next.js app. Variables (secrets) are NOT managed here — they stay in Railway.
 *
 * Migrations run in the pre-deploy step against Neon's UNPOOLED connection (DIRECT_URL) BEFORE the
 * new container takes traffic, so schema and code ship together. `prisma migrate deploy` is
 * non-interactive and idempotent: it applies pending committed migrations, else does nothing.
 *
 * Preview with `railway config plan`, apply with `railway config apply`.
 */

// This repository manages only its own resources in the environment.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "web";

export default defineRailway(() => {
  const web = service("web", {
    source: github("gopigkmax/jk-direct-lms"),
    build: { buildCommand: "npm run build", buildEnvironment: "V3", builder: "NIXPACKS" },
    start: "npm run start",
    preDeploy: "npx prisma migrate deploy",
    replicas: { "europe-west4-drams3a": 1 },
    deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 3 },
  });

  return project("jk-direct-lms", {
    variables: { managed: false },
    resources: [web],
  });
});
