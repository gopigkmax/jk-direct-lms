# Business Blueprint — template

> **What this is.** The single document a client signs off before we build their
> internal tool. It describes *their business*, not our software: the words they
> use, the things they track, the processes they run, and the rules that govern
> them. The app is then built to match it, and every later disagreement is
> settled against this document rather than against somebody's memory of a
> meeting.
>
> **Why it exists.** Two failure modes it prevents:
> 1. **The endless-iteration trap** — demo → "not quite" → rebuild → repeat.
>    Arguments about process are settled on paper (minutes) instead of in
>    software (days).
> 2. **The scope-creep trap** — with a signed blueprint, "we actually also
>    do X" is a *change request* against an agreed baseline, not free rework.
>
> **How to use this file.** Copy it to `docs/BUSINESS-BLUEPRINT.md` in the
> client's app repo, delete these instruction blockquotes as you fill each
> section, and keep it updated for the life of the engagement. It doubles as the
> PRD input for MetaBuilder / the `pm` agent — a well-filled blueprint can be
> handed to a build session almost verbatim.
>
> **Fill order:** 1 → 2 → 3 → 4 → 5 → 6 → 10. Sections 7-9, 11-12 can lag.
> Sections 4 (entities) and 6 (rules) are what the code is actually generated
> from; sections 2 (glossary) and 5 (processes) are what the client actually
> reads and signs.

---

# Part 0 — How to run a blueprint engagement

> *Delete this part from the client-facing copy — it's our method, not their
> document.* Keep it here in the template.

**The problem it solves:** SMB clients cannot give you long workshop hours.
Their people are scattered (site, office, field), nobody owns "the project" the
way an enterprise PMO does, and the one person they nominate as your point of
contact usually owns none of the processes and therefore can't answer anything.

**The method — draft-first, not workshop-first:**

| Step | What you do | Why |
|---|---|---|
| **1. Harvest artifacts** | Collect their real documents *before* asking questions: current Excel sheets, invoice/bill formats, WhatsApp group exports, printed forms, existing software exports. | Their documents encode their process. Reading five real bills teaches you more than a one-hour meeting. |
| **2. Draft the blueprint yourself** | Reverse-engineer sections 2, 4, 5 from the artifacts. Mark every uncertainty explicitly with an assumed default. | People who won't attend a workshop *will* spend 20 minutes correcting a wrong diagram. Correcting is cheap; authoring is expensive. |
| **3. Correct it per process owner** | Take each process to the person who *feels its pain* — the accountant for billing, the site lead for measurement. Never a single generic "POC". | A liaison with no stake in a workflow has no information about it and no authority over it. |
| **4. Sign off** | Get explicit agreement — section 1's sign-off table, per process owner. Email acknowledgement is enough for an SMB; a signature is better. | This is the contractual pivot. After this, changes are change requests. |
| **5. Build to the blueprint** | Every screen traces to a process step, every table to an entity, every threshold to section 6. | Traceability makes "does the app do what we agreed" a checkable question. |
| **6. Walkthrough with their own data** | Migrate/import real data *first*, then walk their people through their own transactions. (ERP consultancies call this a **Conference Room Pilot**.) | Nobody engages with a demo containing fake data. Everybody engages when they see their own numbers. |
| **7. Roll out one process at a time** | Pain order — the process that hurts most goes live first. Never big-bang. | One process live and genuinely useful buys the political capital for the next one. |

**Terminology worth knowing** (so you can talk to clients who've been pitched by
consultancies): the whole discipline is **BPM** (business process management);
the diagrams are **BPMN** swimlanes; the "how it works today" vs "how it will
work" maps are **as-is / to-be**, and the difference between them is a
**fit-gap analysis**. The entity model in section 4 is what Palantir markets as
an **ontology** and what software engineering calls **domain-driven design** —
its shared vocabulary is the **ubiquitous language** (section 2), and the
workshop technique for extracting it fast is **event storming**. What SAP
implementers call the **Business Blueprint** is this document.

**Fidelity discipline:** do not rabbit-hole into BPMN tooling. For an SMB, a
swimlane table plus a state list beats a formally-correct BPMN diagram nobody
will read.

---

# Part 1 — The blueprint

## 1. Cover & sign-off

> Fill in on first draft. The sign-off table is the point of the document — one
> row per process, each owned by the person who actually runs it.

| | |
|---|---|
| **Client** | `<Client name>` |
| **Engagement** | `<what we're building, one line>` |
| **Version** | `v0.1 — DRAFT` |
| **Date** | `<date>` |
| **Prepared by** | `<you>` |
| **Status** | DRAFT / IN REVIEW / **SIGNED OFF** / SUPERSEDED |

**Sign-off**

| Process | Process owner (name, role) | Reviewed | Agreed |
|---|---|---|---|
| `<process 1>` | | ☐ | ☐ |
| `<process 2>` | | ☐ | ☐ |
| **Whole blueprint** | `<sponsor / director>` | ☐ | ☐ |

> **Change control.** Once signed, changes to this document are logged in
> section 12 and re-agreed by the affected process owner. Work that contradicts
> a signed section is a change request, estimated separately.

## 2. Glossary — the client's words

> The most valuable and most skipped section. Use **their** vocabulary, not the
> industry's and not the software's. If they say "RA bill", the app says RA
> bill. Mismatched vocabulary is where most rework hides, because both sides
> think they agreed.
>
> Include every term that appears on their forms, even obvious-looking ones —
> especially ones where you suspect the standard meaning doesn't apply.

| Their term | What it means here | Appears in the app as |
|---|---|---|
| `<term>` | `<plain-English definition, in their sense>` | `<entity / screen>` |

## 3. Roles & responsibilities

> Who exists, what they do, and — critically — **what they approve**. Include
> external parties (consultants, vendors, customers) even if they never log in;
> they still appear in processes.

| Role | Who (names) | Responsible for | Approves | Has a login? |
|---|---|---|---|---|
| `<role>` | | | | Yes / No |

**Approval authority**

| Decision | Approver | Threshold / condition |
|---|---|---|
| `<decision>` | `<role>` | `<value or rule>` |

## 4. What we track — the entity model

> The **ontology**: the things the business keeps records about, and how they
> relate. This is what the database is generated from. Written for the client:
> one row per entity, in their words.

### 4.1 Entities

| Entity | In their words | Key facts recorded | Created by | Lifecycle (§4.3) |
|---|---|---|---|---|
| `<Entity>` | | | `<role>` | `<states>` |

### 4.2 How they relate

> A mermaid ER diagram or a plain nested list. Keep the *spine* — the main
> left-to-right chain the business runs on — callable out in one line, because
> that sentence is the app.

**The spine:** `<A → B → C → D → E>`

```mermaid
erDiagram
  A ||--o{ B : "relationship"
```

### 4.3 Lifecycles

> For every entity that has a status, list its states and who moves it between
> them. State diagrams catch more design errors per minute than any other
> artifact — they force the question "what happens if it's rejected?"

- **`<Entity>`:** `STATE_A → STATE_B → STATE_C` (or `REJECTED`) — moved by `<role>`

### 4.4 Derived, not entered

> Numbers the system calculates rather than stores. Listing them prevents the
> classic argument where the client enters a total by hand and it disagrees
> with the computed one.

- `<figure>` = `<formula in words>`

## 5. Processes

> One sub-section per process. A process is worth its own sub-section when it
> has a distinct trigger and a distinct owner.
>
> Include **"How it works today"** — the as-is. It proves you understood their
> reality, and it's what makes the client trust the rest of the document. The
> gap between today and the to-be table is the value you're delivering, stated
> in their terms.

### 5.x `<Process name>`

**Owner:** `<role>` · **Trigger:** `<what starts it>` · **Ends when:** `<done condition>`

**How it works today:** `<as-is, 2-4 sentences, including the pain>`

**How it will work:**

| # | Step | Who | System does | Output |
|---|---|---|---|---|
| 1 | | | | |

**Approvals in this process:** `<who approves what, at what threshold>`

**What changes for people:** `<the honest 1-3 line answer to "what do I have to do differently">`

## 6. Business rules & thresholds

> Every number and policy the business runs on, each with a **status** and — if
> it's configurable — the **config key** it maps to. This is the section that
> earns the document: it's where "we'll figure it out later" gets converted
> into either a confirmed value or an explicitly-flagged assumption.
>
> **Rule:** every configurable rule listed here must correspond to a real key in
> the app's config, and every knob in the config must appear here. If a rule is
> *not* configurable, say so — "hardcoded, change requires code" is useful
> information for the client.
>
> For anything unconfirmed, state **the default we assumed**. "We assumed
> ₹50,000 — correct this number" gets an answer; "what's your threshold?" does
> not.

| # | Rule | Value | Status | Config key |
|---|---|---|---|---|
| R1 | `<rule in one line>` | `<value>` | ✅ Confirmed / ⚠️ Provisional / ❓ Open | `<key or "hardcoded">` |

## 7. Exceptions & edge cases

> Where ERPs die. Capturing even the top three exceptions per process builds
> disproportionate trust, because it shows you know the happy path isn't the
> job.

| Process | Exception | What the system does |
|---|---|---|
| `<process>` | `<what goes wrong>` | `<handling, or "out of scope for v1">` |

## 8. Documents & data

> Which real-world documents exist, and what each becomes in the app. Also the
> migration question: what existing data has to come in before go-live, and in
> what format.

| Document | Today | In the app |
|---|---|---|
| `<doc>` | `<Excel / paper / email>` | `<record it becomes / attachment / generated by app>` |

**Data to migrate before go-live:** `<what, how much, from where, in what shape>`

## 9. What each role needs to see

> Drives the dashboards and reports. Ask "what decision do you make with it" —
> a report nobody decides anything with doesn't get built.

| Role | Needs to see | To decide |
|---|---|---|
| `<role>` | `<view/report>` | `<decision>` |

## 10. Open decisions

> The live question list. Every open item carries the default currently in the
> code, so silence still yields a working system and answering is cheap.
> Build-blocking items are marked ★.

| # | Question | Why it matters | Assumed default | Owner | Status |
|---|---|---|---|---|---|
| Q1 | | | | | Open / Answered `<date>` |

## 11. Rollout plan

> One process at a time, in pain order.

| Phase | Process going live | Users | Data needed first | Target |
|---|---|---|---|---|
| 1 | | | | |

**Per phase:** migrate real data → walkthrough with their own numbers → correct
→ train the process owner → go live → the process owner trains their team.

## 12. Change log

| Date | Version | Change | Requested by | Impact |
|---|---|---|---|---|
| | | | | |

---

## Appendix A — Traceability

> The blueprint↔app map. Keeps the promise that the software matches the
> document, and tells the next person (or build agent) where a rule lives.

| Blueprint | App |
|---|---|
| §4 `<Entity>` | `prisma/schema.prisma` model `<Model>` |
| §5.x step `<n>` | `<route>` |
| §6 R`<n>` | `<config key>` |
