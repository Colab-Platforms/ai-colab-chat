# Enterprise / Business Org Plan Design & Implementation Plan

Status: **Plan approved, no code written.** Do not start implementation until a phase is explicitly confirmed.
Last updated: 2026-10-15

---

## 1. Goal

Let companies buy a plan **per seat**. One org admin manages employees (video editors, researchers, coders, …), defines roles, sets feature/quota limits, and monitors usage. Regular (non-org) users must see **zero change** in behavior.

## 2. Locked decisions

| # | Decision |
|---|----------|
| 1 | **Per-seat wallets.** Each seat keeps its own `UserWallet` / `CreditWallet`; the org funds them. No shared org pool (would require editing ~9 deduction sites in `chat.stream.ts` plus document/image/video). |
| 2 | **Org admin sees metrics only never chat content.** No chat-read endpoints; org queries never join `Chat`, `Message`, `Attachment`, `GeneratedDocument` content. |
| 3 | **Pricing undefined for now** (₹/seat, min seats, yearly discount). Stored as per-subscription config; set later. Phase 0 uses a placeholder. |
| 4 | **Billing: both** Cashfree self-serve and manual GST invoice. |
| 5 | **Fresh accounts only.** An email that already has a `User` cannot be invited; no merging of personal accounts into an org. |
| 6 | **Roles fully admin-defined** (no presets). |
| 7 | **Orgs are created by the platform admin only** (converted from a `DemoRequest`). No self-serve create-org. |
| 8 | **Grace period after non-payment: 7 days**, then org subscription → EXPIRED, members fall back to Free. |
| 9 | **Role deletion is blocked while any member uses the role** (no auto-move). |

## 3. Current codebase facts this plan builds on

- Everything is per user: `UserWallet`, `CreditWallet`, `Subscription`, `Folder`, `Chat`, `UsageLog` all keyed by `userId`.
- `getUserPlanContext(userId)` in `backend/src/modules/plan-access/planAccess.service.ts` is the **single** place deciding which plan governs a user. Chat, video, document, image all call it.
- Wallet deduction + `usageLog.create` happen in ~9 places in `chat.stream.ts` and in `message.service.ts`, document, image and video services.
- JWT carries only `id`, `role` (`USER | ADMIN | SUPERADMIN | GUEST`), `timezone` (`auth.service.ts createToken`). Roles are platform-level only.
- `tokenReset` cron runs globally on the 1st and iterates `Subscription` rows only.
- Chat model choice is not plan-restricted today; gated only by wallet balance (`chat.stream.ts` ~L995).
- `DemoRequest` already captures company / teamSize; frontend has `/business` and `(admin)/admin/demo-requests`.
- Existing patterns to reuse: `createWalletTransaction`, `Invoice` + `invoice.service`, `Payment` tax snapshot rule (never re-derive tax), `SubscriptionReminder`, Cashfree service + webhook controller.

## 4. Core logic

1. An **Organization** is a container with seats. Every seat is a normal `User` with their own wallet, chats and folders.
2. A single **OrgMember** row links the user to the org and to one admin-defined **OrgRole**. The role holds the policy: allowed features, models, quotas.
3. `getUserPlanContext()` checks org membership first. No membership ⇒ existing code runs unchanged (one extra indexed lookup).
4. All org logic is behind an `ENTERPRISE_ENABLED` env flag so it can ship dark.

## 5. Data model (additive only user runs migrations)

```prisma
enum OrgStatus       { ACTIVE SUSPENDED CLOSED }
enum OrgMemberRole   { OWNER ADMIN MEMBER }          // console permissions
enum OrgMemberStatus { INVITED ACTIVE SUSPENDED REMOVED }
enum OrgBillingMode  { CASHFREE MANUAL_INVOICE }

model Organization {
  id, name, slug @unique, gstin?, billingEmail, billingAddress Json?,
  status OrgStatus, allowedEmailDomains String[],
  createdByAdminId, demoRequestId? @unique, createdAt, updatedAt, isDeleted
}

model OrgRole {                    // admin-defined: "Video Editor", "Coder", ...
  id, orgId, name, description?, isDefault Boolean,
  monthlyTokens Int, monthlyVideoCredits Int,
  imageGenEnabled, documentGenEnabled, videoGenEnabled,
  codeWorkspaceEnabled, voiceEnabled Boolean,
  modelPolicy Json,                // {mode:"ALL"|"ALLOWLIST"|"BLOCKLIST", modelIds:[...]}
  videoModelIds Int[],
  dailyTokenCap Int?, perRequestTokenCap Int?,
  @@unique([orgId, name])
}

model OrgMember {
  id, orgId, userId @unique,       // one org per user
  memberRole OrgMemberRole, orgRoleId, status OrgMemberStatus,
  seatAssignedAt, suspendedAt?, removedAt?,
  tokenBonus Int @default(0),      // one-off extra granted by admin this cycle
  @@index([orgId, status])
}

model OrgInvite {
  id, orgId, email, orgRoleId, memberRole, tokenHash @unique,
  expiresAt, acceptedAt?, revokedAt?, invitedByUserId
}

model OrgSubscription {
  id, orgId, planId, status, billingMode OrgBillingMode,
  billingCycle, seatsPurchased Int, minSeats Int,
  pricePerSeat Decimal,            // snapshot at purchase, never re-derived
  currentPeriodStart, currentPeriodEnd, nextBillingDate,
  cashfreeSubscriptionId? @unique, pendingSeatChange Json?
}

model OrgAuditLog {                // admin ACTIONS only never content access
  id, orgId, actorUserId, action String, targetType, targetId?,
  meta Json, ip?, createdAt, @@index([orgId, createdAt])
}
```

**Additive columns on existing tables (all nullable/defaulted):**
- `UsageLog.orgId Int?` (indexed) fast per-org rollups.
- `Payment.orgId Int?`, `Invoice.orgId Int?`.
- `Plan.isEnterprise Boolean @default(false)` hides the Business plan from the public `/plans` list.

## 6. Workflows

### A. Lead → organization (platform admin)

1. Company submits a demo request (existing `DemoRequest`).
2. In `/admin/demo-requests` a new **"Create organization"** action calls `POST /admin/orgs` with: org name, GSTIN, billing email, owner email, seats, billing mode, `pricePerSeat`.
3. Service creates `Organization`, `OrgSubscription` (PENDING), a default `OrgRole`, and sends an `OrgInvite` to the owner email as `OWNER`.
4. Billing settles one of two ways:
   - **Manual invoice:** platform admin marks invoice paid → subscription ACTIVE.
   - **Cashfree:** owner pays via payment link or subscription mandate (reusing `subscription.cashfree.service`); webhook sets ACTIVE.

### B. Invite and accept (fresh account)

1. Owner/admin creates invite (email, `OrgRole`, member role). Checks:
   - email domain ∈ `allowedEmailDomains` (if configured);
   - active seats + pending invites ≤ `seatsPurchased`;
   - **email must not already belong to a `User`** → else 409 "This email already has an account. Use a different work email."
2. Email a link with a random token; only `sha256(token)` stored; expires in 7 days.
3. `GET /org/invites/:token` validates. `POST /org/invites/:token/accept` (name + password) runs in **one transaction**:
   - create `User` (reuse `register` internals), `isVerified = true`;
   - create `UserWallet` + `CreditWallet`;
   - create `OrgMember` (ACTIVE), consuming a seat;
   - first grant: credit `role.monthlyTokens` with `WalletTransaction` meta `ORG_SEAT_GRANT`.
4. Return a normal JWT (unchanged shape no org data in token).

### C. Request-time access (the key hook)

`getUserPlanContext(userId)`, guarded by `ENTERPRISE_ENABLED`:

```
if (!ENTERPRISE_ENABLED)            → existing code
member = orgMember.findFirst({ userId, status: ACTIVE })   // 1 indexed query
if (!member)                        → existing code, byte-for-byte
sub = org subscription ACTIVE and org ACTIVE?
if (!sub)                           → fall to Free plan (same as expired personal sub)
return { plan: orgPlan, subscriptionId: null,
         org: { orgId, memberRole, policy: OrgRole } }
```

- `PlanContext` gains optional `org?`.
- `assertCanGenerateImage / Document / Video` get one extra branch: `if (ctx.org) use ctx.org.policy`. Video allow-list uses `policy.videoModelIds`.
- New `assertModelAllowed(ctx, model)` called after `getUserPlanContext` in `chat.stream.ts` (entry points + retry paths). No-op when `ctx.org` is absent.
- Daily / per-request caps enforced in the same step by summing today's `UsageLog`.
- New `requireOrg(minRole)` middleware for `/org/*` routes; loads `OrgMember` per request so permission changes apply immediately.

### D. Quota and wallet lifecycle (deduction sites untouched)

- **Monthly grant:** new `crons/orgSeatGrant.ts`, per-`OrgSubscription` period (not global 1st). For each ACTIVE member: clear leftover, credit `role.monthlyTokens + member.tokenBonus`, reset bundled video credits, via `createWalletTransaction`. Idempotent via `currentPeriodStart`.
- **No double processing:** `tokenReset` only iterates `Subscription` rows; org members have none. Lock in with a test.
- **Role edit:** applies from next grant by default; optional "apply now" adjusts balances with a CREDIT/DEBIT transaction + reason.
- **Per-seat top-up:** admin grants N tokens → sets `tokenBonus` and credits wallet immediately.
- **Suspend / remove:** member status changes, wallet zeroed with DEBIT `ORG_SEAT_REVOKED`, seat freed immediately. The user's chats remain private to that account.

### E. Billing

- `pricePerSeat` and `minSeats` stored per `OrgSubscription`, snapshotted per invoice. GST follows the `CreditPricingConfig.gstPercent` pattern; invoice carries GSTIN.
- **Add seats mid-cycle:** charge `price × seats × remainingDays / periodDays` as a prorated invoice; raise `seatsPurchased` on payment.
- **Reduce seats:** stored in `pendingSeatChange`, applied at renewal; cannot go below `minSeats` or active member count.
- **Renewal:** manual-invoice orgs get an invoice 7 days before `nextBillingDate`; Cashfree orgs use mandate + webhook. Reminders reuse the `SubscriptionReminder` pattern.
- **Lapse:** unpaid past **7-day grace** → subscription EXPIRED → members fall to Free via §C. Owner sees a banner. No data deleted.
- **Webhooks:** `subscription.webhook.controller` branches on `metadata.orgId` to an `org-billing` handler. Personal path unchanged.
- Org members cannot buy personal subscriptions (blocked server-side in `subscription.service`).

### F. Org admin console (metrics only)

- **Seats:** list, invite, change role, suspend, remove, resend, bulk CSV invite.
- **Roles:** create, edit, delete (**blocked while in use**).
- **Usage:** per seat / per role / per day from `UsageLog.orgId` tokens, cost, video credits, request counts, top models, last active, quota remaining. CSV export. **No prompt text, no chat titles.**
- **Billing:** subscription, invoices, seat changes.
- **Audit log:** admin actions only (invites, role edits, seat changes, suspensions, quota grants, billing).
- **Settings:** org profile, allowed email domains.

## 7. API surface (new `backend/src/modules/org/`)

```
/admin/orgs              platform admin: create, list, suspend, mark-invoice-paid
/org/me                  my org, role, policy (drives UI)
/org/members             GET, POST (invite), PATCH :id, DELETE :id
/org/roles               CRUD
/org/usage               summary, by-member, export
/org/billing             subscription, invoices, seat-change
/org/audit               list
/org/invites/:token      GET, accept
```

New files: `org.route / controller / service / validators.ts`, `org-billing.service.ts`, `org-policy.service.ts` (`assertModelAllowed`), `crons/orgSeatGrant.ts`. Mounted in `routes.ts` as `/org`.

**Existing files touched (small, guarded edits):**
- `planAccess.service.ts` org branch in `getUserPlanContext`, org checks in `assert*`
- `planAccessMiddleware.ts` read org policy
- `chat.stream.ts` one `assertModelAllowed` call per entry point (no change to deduction code)
- `subscription.webhook.controller.ts` org branch
- `subscription.service.ts` block personal purchase for org members
- `plan.service.ts` hide `isEnterprise` plans
- `crons/index.ts` register `orgSeatGrant`
- `user.d.ts` optional `planContext.org` type

**Not touched:** wallet deduction code, `tokenReset`, personal subscription flow, JWT shape.

## 8. Frontend

- New route group `app/(org)/org/...`: dashboard, seats, roles, usage, billing, audit, settings. Separate from platform `(admin)`.
- `auth-context` / `plan-capabilities-context` fetch `/org/me` only for org members; locked features show "Not enabled by your organization".
- Members: personal subscription/wallet purchase UI replaced by "Managed by {Org}".
- `/admin/demo-requests`: "Create organization" action.
- `/join/[token]` invite-accept page.
- `/business` card (Phase 0): "Starting at ₹X/seat/month", minimum seats, admin console, GST invoice, data stored in India, no training on your data, **"Your team's chats stay private. Admins see usage, not conversations."**

## 8a. Screen inventory (new UI to build)

Style: reuse the Colab AI v2 light/dark tokens and existing admin components (tables, cards, dialogs) so the org console looks native. Mobile-friendly tables.

### Org admin console `app/(org)/org/*` (visible to OWNER / ADMIN)

| # | Screen | Route | Contents |
|---|--------|-------|----------|
| 1 | Overview | `/org` | Seats used / purchased, tokens used this period, spend, active members (7d), top roles by usage, subscription status + days to renewal, grace-period banner if lapsing |
| 2 | Members | `/org/members` | Table: name, email, role, status, tokens used / quota, last active. Search, filter by role/status. Actions: change role, suspend, reactivate, remove, resend invite. Buttons: Invite member, Bulk invite (CSV) |
| 3 | Invite dialog | modal | Email(s), role, member permission (Member/Admin); seat-availability + domain checks inline |
| 4 | Member detail | `/org/members/[id]` | Usage charts (tokens/day, cost, video credits, requests, top models), quota remaining, grant extra tokens, change role. **Metrics only no chat content** |
| 5 | Roles | `/org/roles` | List with member count, quota, enabled features. Delete disabled with tooltip while members use the role |
| 6 | Role editor | `/org/roles/[id]` | Name; monthly tokens; monthly video credits; toggles (image, document, video, code workspace, voice); model policy (all / allow-list / block-list picker); allowed video models; daily cap; per-request cap; "apply to current balances now" option |
| 7 | Usage | `/org/usage` | Date range; by member / by role / by model / by day; cost; CSV export |
| 8 | Billing | `/org/billing` | Plan, seats, price per seat, next billing date, invoices (GST, download PDF), pay-now link, request seat change (add now with proration / reduce at renewal) |
| 9 | Audit log | `/org/audit` | Filterable list of admin actions (who, what, when) |
| 10 | Settings | `/org/settings` | Org name, GSTIN, billing email/address, allowed email domains, ownership transfer (OWNER only) |

Layout: left sidebar (Overview, Members, Roles, Usage, Billing, Audit, Settings) + "Back to chat" link. OWNER sees Billing and Settings; ADMIN sees Members/Roles/Usage/Audit.

### Employee-facing changes (existing app, small)

- `/join/[token]`: invite accept page (name + password).
- Sidebar: "Organization" entry only for OWNER/ADMIN, linking to `/org`.
- Profile > subscription / wallet / plans: replaced by "Managed by {Org name}" for org members.
- Locked-feature states: "Not enabled by your organization" for disabled capabilities/models.
- Usage screen (`my-usage`): shows quota remaining from the org role.
- Banner when the org subscription is lapsing/expired.

### Platform admin (existing `(admin)` area, small)

- `/admin/demo-requests`: "Create organization" action + form.
- New `/admin/orgs`: list, detail, suspend/reactivate, mark manual invoice paid, edit seats/price.

### Public

- `/business` card update (Phase 0).

### Screens per phase

- Phase 0: `/business` card.
- Phase 1: platform-admin org creation form + `/admin/orgs` list.
- Phase 2: `/join/[token]`, Members, Invite dialog, Roles, Role editor, locked-feature states.
- Phase 3: Member detail (quota/top-up), my-usage quota.
- Phase 4: Billing screen, lapse banners.
- Phase 5: Overview, Usage, Audit, Settings, polish.

## 9. Edge cases

- Last OWNER cannot be removed/demoted; ownership transfer supported.
- One org per user (unique `userId`).
- Seat-overflow race: seat count checked inside the invite/accept transaction.
- Role in use cannot be deleted.
- Org suspended by platform admin ⇒ all members fall to Free immediately.
- Org `orgId` always derived from the caller's resolved `OrgMember`, never from request body.
- Closed org data retention: 30 days then policy job (Phase 6).

## 10. Phases

| Phase | Scope | Verification |
|-------|-------|--------------|
| 0 | `/business` card (frontend only, placeholder ₹) | Visual check |
| 1 | Schema, platform-admin org creation, `getUserPlanContext` org branch behind flag | Tests: non-member result identical with flag on/off; migration handed to user |
| 2 | Invites, accept flow, roles CRUD, policy enforcement (`assertModelAllowed`, capability gates) | Per-capability allow/deny tests; fresh-account 409 test |
| 3 | `orgSeatGrant` cron, quotas, admin top-ups | Idempotency test; `tokenReset` untouched test |
| 4 | Billing: manual invoice, Cashfree, proration, lapse, reminders | Webhook branch tests; grace-period test |
| 5 | Org console UI, usage dashboards, audit log | End-to-end walkthrough |
| 6 | Hardening: CSV export, domain checks, retention job; SSO/SAML + SCIM later | |

Each phase ends with a migration file for the user to run (never executed by Claude) and a short test checklist.

## 11. Future (out of scope now)

- Shared org folders and context memory (ties into context-distillation work).
- SSO/SAML, SCIM provisioning.
- Yearly discount and pricing tiers once pricing is defined.

## 12. Implementation status (updated 2026-10-16)

| Phase | State |
|-------|-------|
| 0 `/business` card | Built. Price line hidden until `ENT_SEAT_PRICE` / `ENT_MIN_SEATS` are set in `public/business-site/index.html`. |
| 1 Foundation | Built: schema, `getUserPlanContext` org branch, platform-admin org creation (`/admin/orgs`). |
| 2 Members, roles, policy | Built: invites + `/join/[token]`, roles CRUD, model/feature/daily-cap enforcement, org console. |
| 3 Quotas | Built: monthly seat refill cron, top-ups, role "apply now", per-reply cap, member usage page. |
| 4 Billing | Built, **changed from the original idea**: invoice per charge (`OrgBill`) paid by Cashfree one-time checkout or bank transfer marked paid by the platform admin. No recurring mandates. `pricePerSeat` is per seat **per month**. 7-day grace, then Free. |
| 5 Console screens | Built: overview, usage (+CSV), audit log, settings + ownership transfer. |
| 6 Hardening | Built: stale seat-add invoices voided/rejected, loud log when a payment can't be applied, rate-limited public invite endpoints, platform-admin "Close organization", invite retention job (90 days), `npm test` with 10 unit tests. **Not built:** SSO/SAML, SCIM, domain verification, DB-backed integration tests. |

Notes: org usage is aggregated through member user ids (`UsageLog.orgId` exists but is unused). Admins see metrics only no endpoint returns chat or message content.
Migrations required: Phase 1 schema, then the Phase 4 `OrgBill` additions. Set `ENTERPRISE_ENABLED=true` to turn the feature on.
