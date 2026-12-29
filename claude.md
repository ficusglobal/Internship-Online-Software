# CLAUDE.md — Ficus Global Internship Portal (frontend)

React 18 + TypeScript + Vite SPA for Ficus Global's internship programme: student self-registration with payment,
cyber-cafe assisted registration, acceptance letters with QR verification, and an admin panel.

## Commands
- `npm run dev` — Vite dev server
- `npm run build` — `tsc -b && vite build`
- `npm run lint` — type-check only (`tsc -b --noEmit`); there is no test suite

## Configuration (`.env`, see `.env.example`)
- `VITE_API_BASE_URL` — backend base **including `/api`** (default `https://internshipwale.com/api`, local `http://localhost:8080/api`).
  API paths in code are relative to it (`/auth/login`, `/student/me`), so never prefix paths with `/api` again.
- `VITE_RAZORPAY_KEY_ID` — Razorpay **key id** (public). Default is the project's live key `rzp_live_U1b00PCcUb2jrH` (real charges)
  (must match backend `razorpay.key.id`). The key *secret* belongs only on the backend.
- Both are read in `src/constants/api.ts`.

## Layout
- `src/App.tsx` — stage machine (no router; the verification path is matched by pathname). Paths: `/student/acceptance-letter/:studentId` (public QR verification) and `*` (app).
  Stages: `sign-in` → `student-home` / `acceptance-letter` (student) | `cyber-cafe` (cafe) | `admin-dashboard` (admin).
  Sessions survive a reload: `lib/session.ts` stores the role, the backend role (`accountRole`), name and token expiry (`authSession`)
  next to `authToken`; an expired token signs the user out. The JWT carries no role claim, so an admin session saved without
  `accountRole` is discarded (sign in again). `logout()` clears them.
- `src/features/auth/auth.tsx` — public landing, role picker, login/registration screens (`SignIn`). `forgot-password-flow.tsx` (same folder) is the student reset.
- `src/features/registration/student-registration-form.tsx` — 5-step student registration
  (verify mobile + email → details (personal + college/course) → academic → review (creates the account) → consent letter + pay).
  Progress is saved in `sessionStorage` (`registration-draft.ts`; never passwords or the terms checkbox), restored after a reload
  (dependent lists reloaded, created account resumed at the last step) and cleared on completion or by "New registration" (header button on every step, asks first; hidden while a payment waits for its confirmation).
  Dropdowns in the form use `DropdownSelector floating` (fixed layer, opens upward when short of room) so the card's scrolling body/footer never hide them.
  `mode="self" | "cyber-cafe"`. Calls `onComplete(response, message, snapshot)`. `email-otp.tsx` (same folder) is the code box;
  it takes an `api` prop (`registrationEmailApi` before registration, default `emailVerificationApi` for an existing account).
- `src/features/consent/consent-upload.tsx` — consent letter status/upload/view, used by the form (step 5) and the letter page.
  `lib/consent.ts` has `prepareConsentFile()` (see "Consent letter of any size" below) and `consentReady()`.
- `src/features/cyber-cafe/cyber-cafe-workspace.tsx` — signed-in cafe registers students, then sees/downloads that student's letter.
- `src/features/letter/acceptance-letter.tsx` — acceptance letter page (preview + Download + details sidebar), used by students and cafes.
- `src/features/letter/acceptance-letter-document.tsx` — the printable A4 letter (794×1123px) incl. verification QR.
- `src/features/letter/acceptance-letter-verification.tsx` — QR landing page; shows TRUE/FALSE.
- `src/lib/auth-api.ts` — fetch wrapper (`request`, throws `ApiError` with `status`), `authApi`, `masterDataApi`, DTO types.
  Bearer token is **opt-in** per call (`request(path, init, auth)`): login, registration, OTP and `/public/master/*` send none;
  `/student/**`, `/payment/**`, `/acceptance-letters/**` and `/admin/**` send it (`auth: true` = stored token, string = explicit token).
  A `FormData` body is sent as multipart; `requestBlob` downloads files (consent letter). Also `consentApi`, `whatsappGroupApi`.
- `src/lib/payment.ts` — Razorpay Checkout loader + `collectPayment()`. The student's email is not sent to Razorpay (prefill, description or notes).
- `src/lib/acceptance-letter.ts` — letter number/date formatting, verification URL, PDF export.
- `src/features/student/student-home.tsx` — student home (status, "My details" from `/student/me`, option cards).
  `whatsapp-group-card.tsx` (same folder) shows the group link on the letter page once paid.
- `src/features/admin/admin-dashboard.tsx` — admin shell, sections gated by role (see RBAC). Sections:
  `admin-reference.tsx` (academic sessions,
  major subjects), `admin-colleges.tsx`, `admin-courses.tsx` (courses + batches), `admin-masters.tsx` (universities + districts),
  `admin-letters.tsx`, `admin-administrators.tsx`, `admin-consents.tsx`, `admin-whatsapp.tsx`, `admin-students.tsx` (single-student lookup) and
  `admin-student-list.tsx` (filtered, paged `/admin/students`); shared form/table helpers in `admin-ui.tsx`. API in `src/lib/admin-api.ts`.
- **Admin panel conventions** (every section follows them):
  - Lists are tables with a search box, filters as searchable `DropdownSelector`s and the shared `Pagination`
    (`shared/components/pagination.tsx`). In-memory lists use `useListView` (`lib/use-list-view.ts`: search + paging + reset on
    filter change); the student list pages on the server (`/admin/students?page=&size=`) with the same component.
  - No form is shown inline. The panel header has an "Add …" button; the row's Edit button opens the same form in a modal
    (`FormModal` in `admin-ui.tsx`, built on `shared/components/modal.tsx`) already filled with the record. Mount the modal only
    while it is open (`{editor && <XModal …/>}`) so each opening starts from fresh values.
  - Deleting or emailing asks first in a confirm modal (`confirmAction`, also before Deactivate: `deactivateConfirm`; host mounted in `AdminDashboard`), never `window.confirm`.
  - Row actions go through `useRowAction` (busy state, toast, confirm). Server field errors show inline in the modal.
  - The actions column (Actions / Details) is always the **last** column and is pinned to the right: give the table the class
    `has-actions` (`TableSkeleton` does it when the last heading is Actions/Details). Every row runs its main action on click
    with `<tr {...rowLink(open)}>` from `admin-ui.tsx` (Edit for master data and WhatsApp groups, Details for students and
    letters, Review for consents, open for cafes); clicks on the row's own buttons keep their own action.
- **Loading and failures** (every screen that calls the API): while data loads show a skeleton shaped like the loaded content
  (`shared/components/skeleton.tsx`: `TableSkeleton` takes the real column headings and row height; `SkeletonRegion` announces
  "Loading" to screen readers) so nothing moves when data arrives (CLS ≈ 0). When a request fails show `ErrorState`
  (`shared/components/error-state.tsx`: what failed, the reason, "Try again"), never a blank area. `lib/auth-api.ts` turns a
  network failure into status 0 "Cannot reach the server…" and a 5xx into a readable message. `useAsync` (`lib/use-async.ts`)
  gives `{data, error, loading, reload}` for one request. A "not found" answer (404) is a normal result, not an error state.
- `src/lib/cache.ts` — 5-minute cache for public master data; admin writes clear the public lists they affect.
- Shared UI in `src/shared/components/`; all global CSS in `src/styles/`. Screens are lazy-loaded (`App.tsx`).
- Styles are global CSS files imported from `main.tsx`/components (`styles.css` is minified; add new styles in separate files,
  e.g. `acceptance-letter.css`). Theme tokens: `--bg --surface --soft --border --text --muted --purple* --shadow`.

## Flows

### Student self-registration
1. Home → "Student registration" → `StudentRegistrationForm` (mode `self`).
2. Step 1 → 2 runs `GET /auth/register/check` (mobile, university registration no., roll no. + college); step 2 → 3 checks the email.
   A taken value is shown on its field (`available: false`, flags like `mobileNoExists`). A failed check never blocks (the register call checks again).
3. Step 3 verifies the email **before the account exists**: `POST /auth/register/email/send-otp` (sent once when the step opens;
   409 = already registered, 429 = cooldown) → `POST /auth/register/email/verify-otp` returns `emailVerificationToken`
   (valid 30 min, single use; the form drops it after 29 min or when the email changes).
4. Step 4 "Create account": `POST /auth/register/student` with the token. Body: `fullName, email, emailVerificationToken, mobileNo,
   password, confirmPassword, collegeId, fatherName, gender, degree, department, departmentOther, semester, academicSessionId,
   majorSubjectId, registrationNumber, collegeRollNumber, batchId, termsAccepted`. Response: `AuthResponse` + `registrationId` + `studentId`.
   Field errors from the server send the user back to the step that holds the field; a refused token sends them back to step 3.
5. Step 5: consent letter upload `POST /student/registrations/{registrationId}/consent` (multipart `file`). Continue needs an uploaded, not rejected letter.
6. Step 6: `POST /payment/create-order` (needs a consent letter) → Razorpay Checkout (`checkoutRegistration`) → `POST /payment/verify`
   (signature check → ENROLLED). A cancelled payment keeps the account: the student can finish from the letter page (consent card,
   "Complete payment"). Retries never register or charge again.
7. Token stored in localStorage (`authToken`, `userId`) → stage `acceptance-letter`.

Registration form fields come from the API (all searchable `DropdownSelector`s): university, district, college, degree
(`/public/master/degrees` → `{code,label,maxSemester}`), department (`/departments?degree=` → codes like `BSC`; codes ending
`_OTHERS` ask for `departmentOther`), semester (`/semesters?degree=`), academic session and major subject (ids), course, batch.
University registration number and college roll number are digits only (max 20, like the backend).

### Cyber cafe registration
1. Cafe signs in (or registers the cafe) → `CyberCafeWorkspace`.
2. Same form with `mode="cyber-cafe"`. The register request sends the cafe's bearer token (`useStoredSession`) so the backend
   links the registration to the cafe. The OTP goes to the student's email; cafe staff enter it.
3. The student's returned token is **not** stored; it is passed to `AcceptanceLetter` as `authToken` to load `/student/me`
   for that student and to pay the order. "Register another student" resets the form.

### Forgot password (students)
Sign-in → "Forgot password?" → `ForgotPasswordFlow`: `POST /auth/password/forgot` → code + new password + confirm →
`POST /auth/password/reset` (checks and uses the code, also marks the email verified). Success returns to sign-in.

### Student login
Login → stage `student-home` (`features/student/student-home.tsx`: letter status and option cards; certificate, course and attendance are "Coming soon"). The acceptance letter opens from its card → `GET /student/me` → `GET /acceptance-letters/me`. If the registration is paid and no
letter exists yet, `POST /acceptance-letters/registrations/{registrationId}` issues it (idempotent).

### Acceptance letter
- Format copied from the physical Ficus Global letter (header waves, logo, "INTERNSHIP ACCEPTANCE LETTER", Letter No./Date,
  To: Student Name / Registration Number / Institution, fixed body text, Supervisor/Head IPO signature block, footer contacts).
  Body references `"<universityCode> Internship Guidelines for Undergraduate Programmes"` (default `LNMU`).
- **Letter number**: issued by the backend, format `FG/<collegeCode>/<courseCode>/<session>/<serial>` (letters issued before Dec 2026 have no course code). Never parse it.
  The page reads it from `GET /acceptance-letters/me` and shows it in the "Letter Number" card and on the letter (`buildLetterNumber`).
  Until issued it shows `Pending`, and Download is disabled. The frontend never generates a number.
- **Date**: `DD-MM-YYYY` of the letter's `generatedAt` (issue date) ?? `acceptanceDate` ?? `registrationDate` ?? today.
- **Download**: `downloadLetterPdf` lazy-loads `html2canvas` + `jspdf`, captures the letter node at 2× and saves an A4 PDF.
  html2canvas quirks we hit: multiple inline SVGs / bottom-anchored SVGs get dropped (the waves are therefore one SVG data-URI
  background image), and CSS `box-shadow` on round elements renders wrong. The preview is scaled with a transform inside a
  clipped frame; `onclone` removes the transform and clipping before capture — keep `data-letter-scaler` on that wrapper.
- If `/student/me` fails, the page falls back to the registration snapshot (when available).

### QR verification
- The page shows TRUE/FALSE and the student's card: enrollment no. (`internshipRegistrationNumber`), department name, photo placeholder (no photo API), university, college, roll no., reg. no., name, father's name, internship domain, major subject, duration as a number of days only (no batch start / end dates, no theory / practical / report / total hours). Every detail is one pill (`shared/components/detail-pills.tsx`).
- QR encodes `${origin}/student/verify/acceptance-letter/<studentId>` (the old `/student/acceptance-letter/<studentId>` redirects there; without an id the page asks for one) (`studentId` = `StudentDetails.id`, falling back to `userId`).
- Page calls the public `GET /public/acceptance-letters/verify/{studentId}` (no login; unknown id → 404 "This QR code is not valid" → FALSE). Fields are read tolerantly in `toCard()` (acceptance-letter-verification.tsx) — confirm the real response names. (Old behaviour below used `/student/{id}`.)
- Legacy: `GET {API_BASE_URL}/student/{studentId}`.
  2xx with a student record (or `verified: true`) → **TRUE**; 400/404 ("Student not found") → **FALSE**;
  401/403/network/5xx → "Verification unavailable" (never FALSE, a genuine letter must not look fake).
- Real response shape (both `/student/me` and `/student/{id}`): `studentId, studentName, studentRegistrationNumber, email, mobileNo,
  fatherName, collegeName, collegeCode, courseName, batchName, registrationStatus, …`, mapped by `toStudentDetails()` in auth-api.
  `{id}` accepts the auth `userId` or `studentId`; the QR uses `studentId`. No `courseCode` (resolved from master data by name),
  no `registrationDate` (so the letter date falls back to today), no payment fields.
- Whoever scans the QR is usually not logged in, so the backend must allow this endpoint without auth
  (or expose a dedicated public verify endpoint returning minimal fields). Currently the live API rejects anonymous calls.
- Hosting must rewrite unknown paths to `index.html` (SPA fallback) so the QR deep link loads.

### Consent letter and WhatsApp group
- Consent: status `GET /student/registrations/{id}/consent/status` (`consentStatus` is PENDING even before upload — check
  `consentUploaded`), file `GET /student/registrations/{id}/consent`. A new upload resets to PENDING; an APPROVED letter
  cannot be replaced by the student. Admin review: `GET /admin/consents?status=`, `PUT /admin/registrations/{id}/consent`
  `{status: APPROVED|REJECTED, reason}` (reason required for REJECTED, ≤ 500 chars).
- WhatsApp: one group per college + batch (`/admin/whatsapp-groups`, links must start with `https://chat.whatsapp.com/`),
  `POST /admin/whatsapp-groups/{id}/send-pending?resend=` emails it. Students: `GET /student/registrations/{id}/whatsapp-group`
  (400 before payment, 404 while no group exists).

### RBAC
- `/api/admin/**` is **SUPER_ADMIN only** (SecurityConfig). SUPER_ADMIN sees every dashboard section.
- UNIVERSITY_ADMIN counts as an admin only on the "owner or admin" endpoints (`/student/{id}`, consent status/file, letter by
  registration, WhatsApp group), so its dashboard has just **Students** (lookup by student ID or user ID)
  and **Attendance** (class list upload only, `POST /attendance/import`).
- Students and cafes reach registration-scoped endpoints only for their own / their registered students (backend checks).

### Master data (admin)
- Lists come from `/admin/master/{universities|districts|colleges|courses|batches|academic-sessions|major-subjects}` (include inactive); updates are partial PUTs.
- JSON active flag: `active` on University/College, `isActive` on Course/Batch/WhatsApp group. Academic sessions and major subjects are
  written with `active` but read back as `isActive` (`isRecordActive()` in `admin-api.ts`). Session names must look like `2023-2027`.
- Student list: `GET /admin/students?status=&universityId=&collegeId=&courseId=&batchId=&page=&size=` (SUPER_ADMIN). `adminApi.students`
  accepts a Spring page (`content`, `totalElements`, `totalPages`) or a plain array (paged locally).
- Letter search filters (`/admin/acceptance-letters`) are dropdowns: college (value = college code) and session (value = session name).
- Delete of a record in use returns 409 with "Set it to inactive instead". College code ≤ 30 chars, no `/` (it is in the letter number).

## Backend contract assumptions / TODO
- `AuthResponse`: `{ token, userId, name, email, role: SUPER_ADMIN | UNIVERSITY_ADMIN | STUDENT | CYBER_CAFE }`.
- Payments are server-verified: `/payment/create-order` (needs the registration, a verified email and a consent letter) and `/payment/verify`
  (signature check with the key secret, then ENROLLED). The frontend sends no payment fields to `/auth/register/student`.
- `StudentDetails.letterNumber` is not returned by `/student/me`; the letter number comes from `/acceptance-letters/me`.
- **DB migration**: `sql/email_verification.sql` (in the backend repo) must be run before starting the backend,
  because `ddl-auto=validate`.

## Conventions
- Formik for forms, lucide-react icons, bilingual (English / Hindi) copy on student-facing screens.
- `toast.success/error` from `shared/components/toast.tsx` for feedback; there is no `toast.info`.
- `qrcode.react` v4 has only named exports (`QRCodeCanvas`, `QRCodeSVG`) — no default import.

## Cyber cafe workspace, admin cyber cafes, pills, page sizes, URL state
- Source of truth for endpoints: "Internship Portal API — Frontend Integration Guide" (Downloads). Cafe: `GET /cyber-cafe/summary`, `GET /cyber-cafe/students`;
  admin: `GET /admin/cyber-cafes[/summary|/{id}]`, `GET /admin/students?cyberCafeId=…&search=&status=ENROLLED|REGISTERED|CANCELLED&registeredBy=&…`.
  Student list size is 1–200 on the server; page size 500 is read as 5 requests of 100 (`fetchStudentPage`, `lib/student-page.ts`).
- QR verification is by **verification code**, not student id: `GET /public/acceptance-letters/verify/{code}` (200 `valid` true/false, 404 unknown). The QR on the letter is drawn from the letter's `verificationUrl` (backend sets it).
  Pages: `/student/verify/acceptance-letter/:code` and `/verify-letter/:code`.
- **List state lives in the URL** (`lib/use-url-state.ts`: `useUrlState`, `useUrlSearch`, `useUrlPaging`; `useListView` uses them). Every list/table: filters as `?status=&college=…`, search `?q=`, `?page=` (1-based), `?size=`; a second table on a page uses a prefix (`batches.q`). Use these hooks for any new list.
- `features/admin/student-list-panel.tsx` is the one student list (admin all students, admin cafe students, cafe's own students); `shared/components/app-shell.tsx` the shared signed-in layout; `Panel fill` makes a card as tall as the window with the table scrolling inside.
- Cafe routes: `/cyber-cafe/students[/:studentId]`, `/cyber-cafe/internship-registration`. Admin: `/admin/cafes[/:cafeId]`.
- Student details are one field per pill (`DetailPills`); tables have one detail per column. `PAGE_SIZES` = 10, 50, 100, 200, 500 (default 10); every table row is exactly 60px (`app-shell.css`, long values are cut with an ellipsis).
- Login pages link to their sign-up (student ↔ register, cafe ↔ cafe register).
- **Photo** (optional, API guide "Student photo"): `features/photo/photo-upload.tsx` (registration step 5 "1 · Photo", and the letter page card) resizes in the browser (`lib/photo.ts`) then `POST /student/registrations/{id}/photo`. The image needs the token, so it is loaded as a blob (`lib/use-photo-url.ts`, `shared/components/student-photo.tsx`). Not on the acceptance letter. Shown on student home, admin student profile, student tables (Photo column) and the public verify page (`photoUrl` is public there).
- Public pages have no contact strip; contact details (training@ficusglobal.com) are in the home page footer. Printed certificates keep their own email.
- Sign-in screens (student / cafe / admin) use `features/auth/login-hero.tsx` + `styles/login-screen.css` (classes `login-screen`, `login-hero`, `signin-panel`; the old `.auth-page` rules are not used there).
- Logo: `shared/components/brand-logo.tsx` (globe + wordmark like the letter) is used in the site header, admin/cafe shell, student home, letter page and verify page. Student home (`features/student/student-home.tsx`) has a hero with the profile picture (`profile-photo.tsx`, same photo as the letter), progress steps and quick-action cards.
- Registration card (`styles/registration-polish.css`): two-pane on ≥1100px (gradient step rail on the left, form on the right), roomier fields; below that the old horizontal stepper.
- Home page (`features/home/home-page.tsx`, `home-data.ts`, `home-content.ts`, `styles/home-page.css`): banner (auto-sliding Student / Cyber cafe carousel, no tabs; Pexels photos from India `src/assets/banner-*.webp`), course cards (public `/public/master/courses` + `/batches` for the fee), features, cyber cafe partner banner, FAQ (student / cafe; answers describe real features — keep them in sync). Sign-in screens were simplified again (no floating letter, calmer gradient).
- Header: Home / Features (section id `features`; the section itself is titled "We Provide") / FAQ / Contact scroll to #sections on the home page and the lit tab follows the scroll (scroll-spy in `site-nav.tsx`, listeners removed on unmount). `shared/components/whatsapp-fab.tsx`: floating 'Need support' WhatsApp button (wa.me/917654441009) on public pages, bounces every 7s, timers cleared on unmount.
- After payment: `/student/payment-success` (`features/payment/payment-success.tsx`, also used by the cyber cafe workspace) with the button "Generate / View acceptance letter" (POST /acceptance-letters/registrations/{id}, retried once on 409/5xx), then the letter page. The letter QR encodes the backend's `verificationUrl` (rebuilt from `verificationCode` if it lacks the code) (the code itself is not printed on the letter).
- QR address (`verificationUrl()` in `lib/acceptance-letter.ts`): the backend's `verificationUrl` is drawn as given; it is rebuilt from the code on this site only when missing, without the code, or on a placeholder/local host (yourdomain.com, example.*, localhost). The verify page also accepts `/verify-letter` (type or paste a code or whole address, `cleanCode()`).
- API guide 1 Dec 2026: student list size is 1–500 (one request); dropdown/master lists arrive A–Z from the backend (Others last) and are shown as received (no frontend sorting; sessions are reversed to show the newest first); admin café list is A–Z by shop name. Student lists are paged by the server: each request sends `page` and `size` (no sort parameter exists, so newest first). Consent file limit is 1 MB. A 401 on a call that sends the stored token (or a 403, the live server's answer to a dead token, once the role's own endpoint refuses it too: `checkSession` in `lib/auth-api.ts`) fires `SESSION_EXPIRED_EVENT` → App signs out and opens that role's login. `acceptanceLetterApi.generate` retries once on 409/5xx.
- Logo image: `src/assets/ficus_logo_small.png` (embedded in the build by `assetsInlineLimit` in `vite.config.ts`), made from `src/assets/ficus_logo.png` (transparent cut-out of your `ficus_logo.jpeg`, kept next to it) is used by BrandLogo (all headers), the letter + certificate header and the favicon (index.html).
- **API changes 8 Dec 2026**:
  - Cafe sign-up (`features/auth/cafe-register-form.tsx`) verifies the email by OTP first (`registrationEmailApi`) and sends `emailVerificationToken`. `CredentialsForm` in `auth.tsx` is sign-in only.
  - Cafe approval: `cafeApproval()` in `lib/cafe-api.ts` (APPROVED / PENDING / NOT_APPROVED = not verified with a note). The workspace reads `/cyber-cafe/summary` on every section change; unapproved cafes see a notice and cannot open the form, except to finish a student whose account already exists (draft `session`). Admin: `/admin/cafes?verified=`, approve/suspend via `/verify` and `/unverify`.
  - Public batches list only what can be joined **now**: the form reads it with `masterDataApi.freshBatches` (uncached) and keeps the chosen batch in the registration session, so the fee never depends on the list. An unknown fee must always go through `/payment/create-order` (never treated as free).
  - Batch updates send only changed fields; `clearRegistrationDates` removes both dates, `clearMaxStudents` the limit. API date-times are India time without a zone: show as they are.
  - `PATCH /admin/students/{id}` (SUPER_ADMIN, `canEdit` on `StudentsSection`): the answer replaces the student record (absent = removed). Student lists also filter by `?subject=&from=&to=`.
  - `useUrlState` builds on `window.location.search`, so several updates in one handler add up.
- **UI changes 8 Dec 2026**:
  - The chosen course is called "Purposed Course" everywhere: use `constants/labels.ts`, never a literal.
  - No amount is shown before the last registration step, where it is the "Convenience fee" (`PaymentSummary`); paid students see only "Paid".
  - The profile picture is only in the last registration step. Student home progress includes the consent letter's review status.
  - Cyber cafes are Active (API `isVerified`) or Inactive (the default); Activate = `/verify`, Deactivate/Reject = `/unverify` with a reason.
  - `DropdownSelector` floats by default, so tables and scrolling cards never hide its list.
  - Add batch asks "When does this batch start?" (New batch / Backdated entry). The API refuses a past start date on create but
    accepts it in an update, so a backdated batch is created starting today, then PUT with its real dates (`createBackdated` in
    `admin-courses.tsx`); if that second call fails the admin is told to fix the date with Edit (no second create).
- **Export (10 Dec 2026)**: `StudentListPanel exportScope` adds an "Export" button + popover (`features/admin/student-export.tsx`).
  `"university"` (admin student list): university and college required, registration dates optional. `"dates"` (cafe's own list,
  admin cafe detail): dates only. It reads every page of the same list API (`size=500`, `fetchAllStudents` in `lib/student-export.ts`)
  and saves Excel (`lib/xlsx.ts`, a small built-in .xlsx writer, no library) or PDF (jspdf, main columns). The last export's choices
  open the next one. Phones show the popover as a bottom sheet. Nothing found = a red error toast, the popover stays open.
- `AppShell` (admin + cafe): on ≥900px a header button collapses the sidebar to icons (76px, tooltips name the sections);
  kept in localStorage `sidebarCollapsed`. Phones keep the slide-in menu. Error toasts are red (`styles/toast.css`).
- Letter: the stamp sits on the left margin just below "Thank you." (`.fg-letter-sign` has a negative top margin; `.fg-letter-sign-block`
  keeps 96px for stamp + signature). The footer sits about 30px below the bottom orange band.
- The photo upload does not say "optional" anywhere.
- Letter: the signature starts on the left margin, centred on the stamp's height; the filled-in details (`.fg-fill`) are black, like
  a black pen; the footer is three columns, each line with an icon: address + www.ficusglobal.com |
  info@ficusglobal.com + training@ficusglobal.com | +91-8051333007 (call) + +91-7654441009 (WhatsApp, the site's chat number).
- **Changes 12 Dec 2026**: consent letter and photo uploads are limited to **400 KB** (500 KB since 28 Dec 2026) in the portal (`CONSENT_MAX_KB` in `lib/consent.ts`,
  `PHOTO_MAX_KB` in `lib/photo.ts`; the backend allows more). The photo hint shows only the KB limit. Photo heading: "Upload Profile Image".
  Registration: step 2 is "Personal Details"; the college dropdown shows the college name only; the review page shows one value per row
  (University, College, Purposed Course, Batch, Degree, Department, Semester, …, no district). No payment status is shown to students
  (student home, payment-success page, acceptance letter page; the "Complete payment" card for unpaid students stays).
  Home footer: Head office (Central Ashoka, Argora, Ranchi) and Branch office (Rosera, Samastipur); "Ficus Global" in the copyright is amber.
  The letter footer keeps its own address.
- **Attendance (18 Dec 2026)**, from "Attendance API reference": `lib/attendance-api.ts` (endpoints), `lib/attendance.ts` (formatting, 15 rows per page).
  - Batch form: class start/end time (both or neither; removed with `clearClassTime`) and supervisor name (required for a new batch; `""` removes it in an edit).
  - Admin `/admin/attendance?course=&batch=&tab=&date=&student=`: `admin-attendance.tsx` (day sheet: mark all / selected / one, upload list),
    `admin-attendance-approvals.tsx` (Approve / Reject = `/approve` / `/unapprove`, a student's every day), `admin-attendance-forms.tsx` (modals).
    Approved students are locked. Approving opens the day after the batch end date.
  - Sheet: `features/attendance/attendance-sheet.tsx` (A4, PDF through `downloadLetterPdf`). The signature is `supervisorName` in the bundled
    font "Ficus Signature" (Mrs Saint Delafield, `src/assets/fonts`, OFL), drawn as an image by `lib/signature.ts`: no title, initials + surname, slanted, blue ink, underlined. It is used in the attendance rows only; the foot of the sheet has `assets/signature.png` + `stamp.png` like the letter. Father's name, session and mobile are not in the log: they come from `/student/me`
    (student) or `/admin/students` (admin). The log API lists present days only, so absent days print ("A") only if the API sends them.
  - Student home card "Attendance sheet" opens once `GET /student/attendance/logs` says `canDownload`.
- **Red notes (19 Dec 2026)**: on student and cafe screens every note that says what to do, or what follows from it, has the class `action-note`
  (`styles/action-note.css`, colour `--note`, light and dark). Success stays green; admin notes keep their own colours.
  Student home marks what the student must do (upload the consent letter or photo, pay) with `is-todo` in red; "Approval pending" stays amber. Buttons for a student's next action (register, verify,
  continue, upload, pay) have the class `action-button` (red); Back, Download and Logout keep theirs. Unusable (disabled) ones are grey. `EmailNotice` (a card with red headings, `compact` in the form) is also on the student home (`registered`), not on the public home page; in the form it stands above the mobile number. `EmailNotice`
  (`features/registration/email-notice.tsx`) explains on the Verify and Review steps that the email is used for attendance, classes and instructions.
- **Certificate off (19 Dec 2026)**: `CERTIFICATE_ENABLED` in `student-home.tsx` is `false`, so the student's certificate card is disabled ("Coming soon"). Set it to `true` to open it again. Order on the student home (steps and cards): acceptance letter, attendance, certificate; "Coming soon" is red.
- **Calendar (19 Dec 2026)**: every date / time box is `DateTimeField` (`shared/components/date-time-field.tsx`, arithmetic in `lib/calendar.ts`,
  `styles/date-time-field.css`); never use `<input type="date|time|datetime-local">` directly. Same value formats, `min` / `max`, typing still works;
  the panel is a layer on `document.body` (bottom sheet on phones). `onValueChange(value, incomplete)`, `clearable={false}` for a needed date,
  `defaultTime` = the time a picked day gets in a date-and-time box.
- **College fee**: replaced on 28 Dec 2026 by the backend's `specialFee` (see below); `lib/college-fee.ts` was removed.
- **No batch dates (22 Dec 2026)**: public pages, the student flow and the cyber cafe flow never show a batch's start or end date:
  home course cards (hours only), registration batch dropdown (name only, no "Batch dates" line), `PaymentSummary` (no Duration row),
  letter page payment card, QR verify page (Duration = days, else hidden). Kept: admin screens, the printed attendance sheet
  (Internship start/end date fields) and the certificate (switched off).
- **Photo of any size (22 Dec 2026)**: the photo box accepts any image the browser can open (`PHOTO_ACCEPT = "image/*"`: JPG, PNG, WebP,
  HEIC where supported) of any file size. `preparePhoto` always uploads a JPEG under 400 KB: at most 800 px on the long side (halved step
  by step for big photos, smoothing "high", white behind transparency), quality 0.85 → 0.45, then smaller in 0.8× steps down to 400 px;
  ≥ 100 × 100 px is still required. Hint: "Any photo size: it is resized to under 400 KB automatically." The card says "Preparing photo…"
  then "Uploading…", and afterwards "Photo resized: 11.4 MB → 73 KB" (green). The student home camera button uses the same function.
- **Consent letter of any size (22 Dec 2026)**: the resize code is shared in `lib/image-shrink.ts` (`loadImage`, `shrinkImage`, `formatFileSize`),
  used by `lib/photo.ts` and `lib/consent.ts`. `prepareConsentFile` (file box `.pdf,application/pdf,image/*`): a PDF ≤ 400 KB or a JPG/PNG ≤ 400 KB
  is uploaded untouched; any other picture becomes `consent-letter.jpg` under 400 KB (2000 px long side, then down to 1000 px). A PDF over
  400 KB becomes `consent-letter.pdf` under 400 KB (`lib/pdf-shrink.ts`, 22 Dec 2026): pdf.js (`pdfjs-dist`, legacy build, loaded only then,
  with its worker via `?url`) draws every page, each page is saved as a JPEG (long side 1600 → 850 px, quality 0.8 → 0.4) and jspdf writes a new
  PDF with the same page sizes (text is no longer selectable). Refused with a message: password-protected, unreadable, more than
  `CONSENT_MAX_PAGES` (10) pages, or still too large. pdf.js 6: no `isEvalSupported`; clean up with `loadingTask.destroy()`.
  Choosing a file shows "Preparing file…", then "Photo resized: 11.4 MB → 252 KB. Ready to upload." (or "PDF made smaller: …") and turns
  on Upload. Hint: "A photo or PDF of the letter, any size: it is made smaller than 400 KB automatically." The FAQ says the same.
- **API update 28 Dec 2026** ("FRONTEND_UPDATE_GUIDE"; built against `dev.internshipwale.com`, the live server does not have it yet):
  - **Email OTP off by config**: `GET /public/config` → `{emailVerificationRequired}` (`masterDataApi.config()`, cached; 404 = true).
    When false the form's first step is "Contact details" (no code box, the email is checked with `/auth/register/check`) and no
    `emailVerificationToken` is sent. The OTP code is kept for when the flag is true. Cafe *account* sign-up always keeps its OTP.
  - **College**: University → District → College as before (`/public/master/colleges?universityId=&districtId=`); the College
    list has a search box that asks the server (`?search=&universityId=&districtId=`, ≥ 2 letters, 300 ms debounce; name, code or
    town) and shows every college of the university + district again when emptied. Options read "Name (CODE)" with the town below.
    Batches are read per college
    (`/public/master/batches?courseId=&collegeId=`): each batch's `fee` is that college's fee; reloaded when the college changes
    (a new university or district clears the college and the batch).
    Colleges have `specialFee` (admin College form "College fee (₹)", `clearSpecialFee` when emptied).
  - **Registration form**: no photo upload (students add it on the student home); password 8–72; the last step's fee is the chosen
    batch's fee; the letter page's "Complete payment" fee is `payableAmount` (`/student/me`) or the college's batch fee.
    Once create-order answers, both payment screens show its `amount` (`onOrder` of `checkoutRegistration`), which is what is charged.
    "Already paid" answers refresh as paid. Uploads are limited to 500 KB (counted as 500,000 bytes); a 413 without a JSON
    message reads "The file is too large…".
  - **Login 429** (5 wrong passwords): the message is shown and the button is disabled with a countdown (`lockedUntil` in `auth.tsx`).
  - **Cash** (`lib/payments-api.ts`): payment methods are only UPI and CASH.
    Cafe: `GET /cyber-cafe/payments` (`cashAllowed, cashLimit, unsettledCash, remainingLimit, payments`), section "Cash payments"
    (`cyber-cafe/cafe-cash.tsx`), "Accept cash" in the form's last step and on the student profile
    (`POST /cyber-cafe/registrations/{id}/cash-payment {note}`; own unpaid students with a consent letter).
    Admin: "Accept cash" on the student profile and in Late registration (`POST /admin/registrations/{id}/cash-payment
    {receiptNumber?, paidDate?, note?}`, no amount); "Payments" section (`admin-payments.tsx`, `GET /admin/payments?…`, ≤ 2000 rows,
    filters incl. collector type and the person `collectedBy`, totals worked out here, Cancel = `POST /admin/payments/{id}/cancel {reason}`, 409 once the letter is issued).
    Cafe details: "Cash permission" (`PUT /admin/cyber-cafes/{id}/cash-permission {allowed, cashLimit}`, approved cafes only) and
    "Settle cash" (`POST /admin/cyber-cafes/{id}/settle {paymentIds?, reference}`); the cafe list shows Cash / Cash limit / Cash held.
  - **Late registration** (admin section, `admin-late-registration.tsx`): the registration form with `mode="admin"` →
    `POST /admin/students/register` (+ optional `registrationDate`, default = the batch's last registration day). Only batches whose
    registration is over are offered. The answer is the student's details (no token); then consent (admin upload, approved) and
    cash or "Finish without payment".
  - **Admin student profile**: "Email student" (`POST /admin/students/{id}/email {subject, message}`), consent "Upload new file"
    (`POST /student/registrations/{id}/consent?approve=true`, also on the consent review page; Approve works for rejected letters),
    payment card. Edit also changes email, college roll no. (`""` removes it) and registration date; the university registration
    no. is read-only.
  - The student home shows the WhatsApp group card once paid.
- **Letter from the student page (29 Dec 2026)**: the admin and cyber cafe student page (`StudentsSection` in `admin-students.tsx`,
  `/admin/students/:id` and `/cyber-cafe/students/:id`) has, in the Acceptance letter card, "Generate letter" for a paid student
  without a letter (`POST /acceptance-letters/registrations/{id}` with the admin's / cafe's token) and "View / Download" once issued.
  Both open `features/letter/letter-preview-modal.tsx` (lazy-loaded): the same printable letter + "Download PDF". The student's
  details and the issued letter are merged by `letterDetailsFor()` in `lib/acceptance-letter.ts` (also used by the letter page).
