# 0010 — Team workspaces, invitations and roles

Date: 2026-12-01. Status: accepted.

## Context

Phase 9 (MASTER_PLAN §38) asks for teams, invitations and RBAC. Until now every request resolved the user's personal workspace (`WorkspacesService.personal`). Billing is out of scope for now.

## Decision

- Roles: `owner`, `admin`, `member`, `viewer` (enum `Role`, migration `teams_invites_rbac`).
- The active workspace is stored per session (`session.activeWorkspaceId`, a Better Auth additional field with `input: false`, so a client cannot set it at sign-in). `POST /api/workspaces/active` changes it only to a workspace the user belongs to.
- `WorkspacesService.current(req, need?)` replaces `personal()` in every controller. On each request it re-reads the Membership, so a removed member falls back to their personal workspace at once. It returns 403 below `need`, which defaults to `viewer` for GET/HEAD and `member` for writes. Every workspace-owned query keeps filtering by the returned id (THREAT_MODEL I).
- Admin-only: GitHub connect, callback and disconnect; provider keys (PUT/DELETE); device pairing, capability changes and revocation; notification preferences; members and invitations. Owner-only: deleting a workspace, and granting, changing or removing `admin` and `owner`. A workspace always keeps one owner. Viewers can still mark notifications read.
- The personal workspace stays private. It cannot take invitations, be renamed or be deleted. Team workspaces are created from Settings, limited to 20 per user.
- Invitations: one per (workspace, email), valid 7 days, at most 50 pending. The 32-byte link token is returned once and stored as SHA-256. DevHub sends no email, so the admin shares the link. Only a user signed in with the invited email (case-insensitive) can accept. Accepting deletes the invitation, creates the Membership and makes the workspace active, in one transaction.
- Deleting a workspace requires its name in the body and cascades to everything in it. The audit row is kept without a workspace link.

## Consequences

- Switching workspace reloads the web app, so no screen keeps ids from the previous one.
- Notification read state is per workspace, not per user: one member marking an item read marks it for everyone.
- Viewers see a "Somente leitura" note and no main create action on module pages (`PageShell`, Projects, Observability). Row-level edit and delete controls stay visible; the API refuses those writes with a clear 403 message.
- Removing a last owner is checked with count-then-write. Two owners demoting each other at the same moment could both pass (marked `shortcut:` in the code).
- Not done in Phase 9: billing, usage limits per plan, onboarding and support.
