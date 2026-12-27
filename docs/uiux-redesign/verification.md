# Revised concept verification

Date: 2026-12-08. Source of truth: [the selected design specification](README.md). The first sections below record prototype research; the final section records integration of the actual workbench frontend.

## Completed checks

- Both JavaScript files passed `node --check`.
- Repository naming and Markdown link validation passed `npm run check:layout`.
- The dashboard's calculation pass verified the 7-day total (56), verified count (48), pending count (8), mentions (28), recommendations (20), and citations (17). The 30-day total is 240 with 232 verified samples. Platform numerators and denominators sum to the overall values; missing-sample rates are null; date labels cover 12.02 through 12.08 in the 7-day view.
- Light/dark switching changes token values without changing page structure. A page reload retained the selected dark theme.
- Settings is an ordinary peer navigation item with an icon, label, and common selected state.
- Selecting disabled in a question's row updated its select styling and value.
- Deleting the question opened a named confirmation. Confirming removed it from the library, exposed it through the Trash toolbar entry, and allowed restoration to disabled status. Reload reset the fictional fixture changes as documented.
- At 1024px, the question action column, including creation and labelled deletion, fit inside the page. Priority is omitted at this width to preserve operational controls.
- Switching dashboard range to 30 days changed the valid sample count to 232 and correctly omitted an unavailable preceding-period comparison.
- Switching the trend metric to recommendation changed both the line chart and platform comparison. Keyboard Enter on a chart point exposed the platform, interval, rate, numerator, and denominator.
- Filtering the 7-day dashboard to example brand A gave 24 verified answers and 14 mentions; platform samples were 12 each and platform mention counts were 9 and 5. These aggregate to the displayed 58.3% overall rate.
- Visually reviewed the dark dashboard at 1440px, the light dashboard at 390px, and question actions at 1024px. At 390px, dashboard and question-page document width both matched the viewport; the wide question table scrolled locally at 700px.
- A final browser log inspection reported no captured errors.
- Restored all brands, the default 7-day mention-rate dashboard, light theme, and the default browser viewport. Preserved the preview tab for review.

## Boundary

This prototype is served only from localhost and does not invoke model services, sample external AI platforms, publish content, or write business data. All measurements are derived from explicit fictional observations in `dashboard.js`; operational output records are also illustrative.

At the prototype verification stage the production application had not yet been changed. See the integration record below for the completed source changes. Authentication, real role permissions, existing databases, external integrations, and real metric performance require verification when this design is integrated. A complete assistive-technology and touch-target audit is also part of production integration, not claimed here.

## Flat collection revision

The user's screenshot identified an unnecessary outer rounded card, a redundant status tab strip, boxed toolbar controls, tinted state pills, and oversized row spacing. The revised question collection follows the [Linear issue list](https://refero.design/pages/ab6ce0f5-7d32-4e4e-bdd4-d47a817c1d3e) and [1Password member table](https://refero.design/pages/d124ab9b-6208-47dc-aa97-f1255c7d6033) patterns researched in Refero.

- The main page directly contains the heading, one toolbar, conditional bulk actions, one table scroll region, and the footer. There is no outer card, nested table panel, or status tab strip.
- Browser inspection found exactly two row options, enabled and disabled. The filter includes an all-states query plus those two values; “all” is not a stored state.
- Two disabled records were shown when filtering to disabled. Enabling one reduced the filtered result to one.
- A disabled record was deleted, appeared in Trash as disabled, and was restored successfully. No third deleted/candidate state is used in the status column.
- Light and dark screenshots were inspected. The default desktop row height measured approximately 57px, and permanent state/action boxes were absent.
- At a 390px viewport the document width remained 390px while the table scrolled within its own 660px region.
- The browser reported no captured console errors during the walkthrough.
- Question styles are isolated in readable `collection.css`. Obsolete question and rejected-concept selector branches were removed from the shared stylesheet rather than adding more competing rules.

## Cross-module consistency revision

- Removed the duplicated avatar initial from the top-right utility bar. Browser inspection found zero header avatars; identity remains in the sidebar footer.
- Content, sampling runs, publications, and tasks now share one collection renderer and the same flat table styles. Settings uses a divided configuration index; analytical sections use ruled surfaces instead of surrounding cards.
- Task search for receipt records returned one matching task. Filtering tasks to running returned one data row. Filtering content to completed returned one manuscript and its detail drawer opened correctly.
- Publication filtering to verified returned one record. Changing monitoring to 30 days displayed 240 captured / 232 verified answers and updated the platform summary.
- The settings execution-environment entry opened the expected configuration detail.
- At 390px, all seven navigation destinations were opened. Every document width matched the viewport, no old panel/table-card nodes remained, and no header avatar was present. The monitoring summary was also inspected visually at that width.
- Inspected the dark task and monitoring layouts, light settings layout, and light dashboard at 1440px. A final captured-console inspection reported no errors.
- Syntax checks and repository layout/document-link validation passed. Business APIs and real data remain outside the prototype's verification scope.


## Production integration verification · selected blue-grey enterprise

- Applied the selected light tokens and unchanged reviewed dark tokens to the actual `apps/workbench/src/public/` frontend and its linked evidence page. The top-left product name and document title are now GEO 工作台; no company name or duplicated header avatar is present.
- All seven work areas were opened in the actual application in both light and dark modes. Existing API-backed pages rendered without error. The visual checks used a separate in-memory database and a labelled TEST session on port 8810, with no real DB, model calls, external sampling or publication.
- Tested the disabled question filter against legacy candidates: it showed four inactive records. Enabling one reduced the list to three and moved keyboard focus to the search control when that row disappeared.
- Deleted one test question through the named confirmation, observed it in Trash, restored it, and confirmed it returned as disabled. All row state menus exposed only enabled/disabled.
- Reload retained dark mode, including on the evidence surface. The evidence page was visually inspected in dark mode at 390px with no document overflow.
- Checked all seven destinations at 390px; every document width was 390px. The navigation remains a compact horizontal strip, and wide tables scroll inside their own region. Checked dashboard width at 1280px, question table width at 1024px, and the light dashboard at 1440px. At 1024px the document width was 1024px and the question table was 786px.
- Browser walkthroughs captured no console errors or warnings. Reviewed desktop light dashboard and dark question/settings layouts against the selected reference. Corrected the platform bar width so generic icon sizing cannot shrink data charts.
- `npm test`: 165 tests passed, zero failures or skips. Added meaningful coverage for weighted metric aggregation, missing denominators, unverified-answer exclusion, Taipei date boundaries, operational state controls and binary question pagination. Existing authentication, publishing, WorkBuddy, attachments, receipts and launcher regressions passed.
- `node --check` passed for both actual frontend scripts; `git diff --check` and repository layout/link checks passed. The isolated browser test does not constitute an external integration or live publication test.

No deployment, live database migration, user-password change or production-data edit was performed. Serving the existing application reads the updated static frontend files; the standalone prototype remains explicitly labelled with example data.
