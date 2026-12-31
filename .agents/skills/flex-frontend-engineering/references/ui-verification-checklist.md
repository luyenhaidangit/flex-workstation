# Post-Change UI & E2E Verification Checklist (`flex-microfrontend`)

Use this checklist after building or modifying any screen, modal, table, or form in
`flex-microfrontend`. Verify only what is actually runnable in the current environment;
explicitly report anything not executed as unverified.

## 1. Static & Build Verification (Required Locally)

- Run the Angular build / type-check (`npm run build` or `npx ng build`) and relevant
  unit tests (`npm test` / targeted spec) after the final edit.
- Confirm zero template binding errors, missing module imports (`SharedModule`,
  `PaginationModule`), or broken SCSS `@import` paths (`core_table`, `core_modal`).

## 2. Interactive Browser / E2E Smoke Check (When Dev Server / Environment Is Available)

Run via the available browser automation tool (e.g. Antigravity `/browser` subagent,
Playwright script, or local E2E test):

1. **Console & Network Cleanliness**
   - Zero uncaught runtime errors or Angular expression-changed (`NG0100`) errors in
     the browser console.
   - No unintended 4xx/5xx API calls or duplicate API requests on initial page load
     (verify `hasLoadedData` guards on edit/detail modals).
2. **Table & List States**
   - Table header renders with `.table-header-primary` (`#EAF4FF` background).
   - Skeleton loading rows render while fetching, data rows render when non-empty,
     and the empty-state row renders when the filtered result is empty.
   - Search (`keyup.enter` and button click), pagination page change, and page-size
     change trigger the expected single request.
3. **Modal & Reactive Form Flows**
   - Modal opens at `modal-xl` width with semantic color alignment (create = `success`,
     edit = `warning`, delete = `danger`, detail = `info`/`primary`).
   - Submitting invalid fields displays `is-invalid` + `invalid-tooltip` messages and
     blocks submission; submit button shows loading spinner while `isSubmitting`.
   - Closing/canceling resets form state cleanly; successful create/edit/delete
     emits its event and refreshes the parent list.
4. **HTTP Error Ownership**
   - Simulated or triggered API failure produces **exactly one** error notification
     (either `AppHttpInterceptor` toast, or inline error + Retry when
     `Header.SkipToastError` is set — never both, and never normal empty state on
     initial load error).
5. **Responsive & Visual Spot-Check**
   - Check at desktop width (~1366px+) and narrower viewport (~768px) that action
     columns, modals, and filter rows do not clip or overflow awkwardly.
