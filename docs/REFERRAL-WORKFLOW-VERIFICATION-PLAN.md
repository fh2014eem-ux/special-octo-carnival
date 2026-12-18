# CHM-SFD Referral Workflow Verification Plan

This checklist documents the verification required before enabling referral workflows against any shared database.

## Implemented paths

- `GET /api/operations/:id/referrals`: branch-scoped referral history, respondents, and attachment metadata.
- `POST /api/operations/:id/referrals`: create a referral and its initial respondents in one transaction.
- `PATCH /api/operations/:id/referrals/:referralId`: update due date, status, response summary, decision, and response notes.
- `POST /api/operations/:id/referrals/:referralId/respondents`: add a respondent.
- `PATCH /api/operations/:id/referrals/:referralId/respondents`: activate/deactivate a respondent without deleting history.
- `POST /api/operations/:id/referrals/:referralId/attachments`: upload a PDF/JPG/PNG file (maximum 8 MiB).
- `GET /api/operations/:id/attachments/:attachmentId`: download using the existing authenticated attachment endpoint.

## UI behavior

- The operation detail page loads referrals from the database API.
- A new referral accepts destination, reason, due date, and multiple respondent names.
- A referral can receive additional respondents; assignments can be deactivated or reactivated.
- A response can be recorded and marked as responded only when a response summary is supplied.
- Pending referrals past their due date are highlighted as overdue.
- Referral attachments can be uploaded and downloaded.

## Required test cases before release

### Authentication and branch isolation
- Unauthenticated GET/POST/PATCH/upload requests return 401.
- Authenticated users without complaint-management permission cannot create, update, or upload.
- A user from Branch A cannot read or mutate Branch B operations, referrals, respondents, or attachments.
- A system administrator can access authorized branches according to the existing administrator policy.

### Validation
- Missing destination or reason is rejected.
- Invalid due dates and unsupported file types are rejected.
- Empty files and files larger than 8 MiB are rejected.
- A response cannot be marked RESPONDED without a non-empty response summary, including when a previous response summary exists and the update attempts to clear it.
- Email addresses supplied for initial respondents or subsequently added respondents must pass validation.
- Invalid respondent names and malformed email addresses are rejected.

### Data integrity and concurrency
- Multiple referrals for one operation receive unique sequential referral numbers.
- Concurrent referral creation does not create duplicate referral numbers.
- Respondent deactivation preserves the respondent row and audit history.
- Referral creation, response updates, respondent changes, and uploads write audit entries.
- Deleting or changing an operation is not part of this feature; existing records must remain intact.

### Runtime verification still outstanding
- Execute the HTTP tests with real test accounts from at least two branches.
- Exercise the migration only on a disposable test database or a local PostgreSQL instance.
- Verify upload/download in the deployed test runtime, including file-name handling and MIME headers.
- Confirm overdue display against the user's intended business timezone.

No production migration or deployment is authorized by this checklist.
