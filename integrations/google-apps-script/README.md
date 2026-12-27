# CHM-SFD Drive reference sync

This Apps Script integration reads the two approved Excel workbooks independently and sends their rows to the isolated CHM-SFD API. It does not edit either source workbook.

## Source files

- Locations: `1ffqU0Jn5q6n9rHIxX7pLzfZO-PILQsgs`
- Projects: `1ShVONcFSl-bqRxBdiKd-SWcfUojFrQY2`

## Setup

1. Create or open the dedicated Apps Script project `CHM-SFD-Drive-Sync`.
2. Copy `CHM-SFD-Drive-Sync.gs` into its script editor.
3. In **Services**, add the Advanced Google service **Drive API** (v3). If prompted, enable Google Drive API in the linked Google Cloud project.
4. In **Project Settings → Script Properties**, set:
   - `CHM_REFERENCE_SYNC_URL`: the exact HTTPS URL of the CHM-SFD Preview deployment plus `/api/reference-import`.
   - `CHM_REFERENCE_SYNC_SECRET`: a long random secret generated for this integration.
5. Add the same secret as the Vercel Preview environment variable `CHM_REFERENCE_SYNC_SECRET`. Do not put the secret in source code, GitHub, or a chat message.
6. Run `syncAllReferences` manually and review the execution log and API response for both files.
7. Only after a successful preview import and data review, consider enabling `installDailyReferenceSyncTrigger`. Do not point this script at Production until the application and data migration have been separately approved.

## Safety and behavior

- The original Drive workbooks are read-only from this script. A temporary converted Google Sheet is created for parsing and then moved to trash.
- Locations and projects are separate import batches.
- The API validates headers and required values before writing. Both the scheduled Drive script and manual upload UI run a dry-run validation first; the Drive script imports only after the validation request succeeds.
- Each import transaction marks the prior reference rows inactive, upserts the new validated snapshot, and writes a `ChmReferenceImport` log record. The transaction is atomic: a failed batch does not deactivate the existing active snapshot.
- Importing a new snapshot makes the new source authoritative for that reference type. Confirm the workbook is the intended complete snapshot before enabling scheduled synchronization.
- The API accepts requests only from a signed-in system administrator or a request carrying the configured shared secret.
- Current API body limit is 4 MiB. If the complete workbook data exceeds this limit, synchronization fails without changing the database; do not split batches until a staged-import design is implemented.
- The current implementation does not import classifications. Their authoritative source remains the approved Word classification reference, not either of these two workbooks.

## Google Forms operational intake

The separate file `CHM-SFD-Google-Forms-Intake.gs` sends each submitted Google Form response to the central operational intake API. It does not replace the Drive reference synchronization above; the two integrations serve different paths.

1. Create/open the Apps Script project bound to the Google Form response spreadsheet.
2. Copy `CHM-SFD-Google-Forms-Intake.gs` into the script project.
3. In **Project Settings → Script Properties**, set:
   - `CHM_INTAKE_URL`: Preview URL ending in `/api/public/intake`.
   - `CHM_INTAKE_API_KEY`: the same secret configured as `CHM_PUBLIC_INTAKE_API_KEY` in Vercel Preview.
   - `CHM_INTAKE_BRANCH`: approved branch key or branch name.
   - `CHM_INTAKE_MODULE`: one of `OPERATIONS`, `FIELD_ADMINISTRATION`, `AWARENESS_REPORT`, `BOX_OPENING_MINUTES`, `MONITORING`, `INVENTORY`.
   - `CHM_INTAKE_FIELD_MAP_JSON`: map each API field to its exact Google Form question title. Example: `{"type":"نوع العملية","applicantName":"اسم مقدم العملية","phone":"رقم الهاتف","subject":"موضوع العملية","description":"ملخص العملية","governorate":"المحافظة","directorate":"المديرية","subDistrict":"العزلة","villageOrNeighborhood":"القرية/الحي","projectNumber":"رقم المشروع"}`.
   - Optional `CHM_INTAKE_ATTACHMENT_FIELD`: exact title of the Google Forms file-upload question.
4. In **Triggers**, add an installable trigger for `chmSubmitGoogleForm`, event source **From spreadsheet**, event type **On form submit**. Authorize access to Drive and external requests.
5. Submit one controlled test response and verify it appears in the matching page under `/intake`, with its source shown as «نماذج Google». Do not enable the trigger on a production form until Preview validation and permissions are confirmed.

The adapter preserves a stable response reference and sends an `Idempotency-Key` to prevent duplicate records if Google retries a trigger. Uploaded files are sent as attachments (up to 5 files and 4 MB total); supported types are PDF, JPG and PNG. The form response and original Drive files are not edited or deleted.
