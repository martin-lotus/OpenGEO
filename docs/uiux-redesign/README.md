# GEO enterprise workbench design specification

Status: selected blue-grey enterprise light theme applied to the production frontend source, 2026-12-08. The user selected a unified structure with light/dark themes, rejected direction B, requested peer-level settings, inline question state controls, deletion, and an outcome-led overview. The existing dark palette is retained. The top-left name is now only “GEO 工作台”. [Open the preview](preview.html).

## Current implementation rules

See the [workbench UI standard](workbench-ui.md) for production forms, controls, citation lists, and acceptance criteria.

## Product direction

Build one enterprise GEO workspace. Light and dark are appearance preferences, not separate information architectures. Both themes use the same navigation, layout, typography, data, controls, and user workflows. Theme switching lives in the persistent top-right utility bar and remembers the user's choice when browser storage is available.

The former A direction emphasized operations and content. The former C direction emphasized platform monitoring with a dark console. Their useful traits are now combined: readable, restrained workspace structure from A; strong monitoring visibility and dark-surface treatment from C. B's horizontal navigation and separate execution-hub composition are removed.

## Research and reference lock

Refero research included three full style systems and product screen comparisons. The first round established the visual language; a second round researched analytical dashboards; a third round inspected flat task and member collections after the user flagged excessive visual nesting.

| Reference | Specific contribution | Excluded |
| --- | --- | --- |
| [Attio](https://attio.com), Refero style `d2774b0c-b85e-43b6-95e2-1da6c69bb504` | Light surfaces, continuous structural rules, compact actions; the user-selected light variant uses enterprise blue | Marketing typography, atmospheric hero graphics |
| [Linear](https://linear.app), Refero style `3affd07f-e21e-46a4-8aee-26accba689a6` | Dark neutral surfaces, fine separators, silver primary actions | Alternative navigation, decorative neon, marketing imagery |
| [Fingerprint overview](https://refero.design/pages/217e2393-6e1d-45cb-a592-6b84dee0e2ec) | Scope, headline measurements, platform drill-down | Trial and upgrade messaging |
| [Spyglass brand analysis](https://refero.design/pages/e9506e73-8702-42f7-a377-d7d0227ccde6) | Dominant trend chart, nearby metric controls, secondary comparative summaries | Advertising-specific metrics, follower counts, brand imagery |
| [Linear issue list](https://refero.design/pages/ab6ce0f5-7d32-4e4e-bdd4-d47a817c1d3e) | Rows directly on the page, light toolbar, compact inline state selection | Multi-stage issue states and product-specific issue identifiers |
| [1Password members](https://refero.design/pages/d124ab9b-6208-47dc-aa97-f1255c7d6033) | A single search/filter row followed by a plainly divided table | Invitation-specific workflow and repeated boxed actions |
| [Zapier record filtering](https://refero.design/pages/025186a6-e9bf-4653-99be-f61f11b635c3) | Unified collection controls, selection, explicit pagination | Transfer-specific workflow and large filter form |

Primary lock: precise enterprise workspace, white/cool-gray surfaces in light mode, charcoal surfaces in dark mode, hairline separators, system sans typography, compact controls. Blue and teal distinguish platform series; success/wait/error colors keep their semantic meanings. All graphics are code-native charts or interface icons. Reject gradients, oversized welcome banners, decorative imagery, separate dark-mode layouts, and composite scores without a defined measurement contract.

## Information architecture

Seven peer-level navigation destinations use identical icon size, label treatment, row height, spacing, and selected state. Settings is part of primary navigation rather than a diminished footer link. Brand scope remains above navigation. The sidebar footer contains the only account identity block. The duplicated top-right avatar initial is removed; the utility bar contains only the prototype label and persistent theme switch.

| Destination | Primary purpose | Main entry action |
| --- | --- | --- |
| Effects dashboard | Understand observed brand visibility, recommendation, and citation outcomes | Inspect platform samples or begin monitoring |
| Customer questions | Maintain saved questions and sampling eligibility | New question or expand candidates |
| Content studio | Organize writing tasks, genres, drafts, and sources | Create from a saved question |
| AI monitoring | Inspect sampling runs, answers, evidence, and verification | Begin monitoring / review answers |
| Publishing center | Queue content, arrange multi-channel publication, track receipts and source citations, and select publishing channels | Arrange publication |
| Tasks | Resolve blockers and inspect execution history | Resume a task |
| Workspace settings | Maintain knowledge, channels, runtime, members, and permissions | Open the relevant configuration section |

## Effects dashboard hierarchy

1. **Scope:** brand and time window, sampling conditions, update time. The prototype supports the last 7 and 30 days.
2. **Outcome measures:** brand mention rate, brand recommendation rate, own-source citation rate, and valid sample count. Each measure has an identifying icon, numerator/denominator, and a definition entry.
3. **Trend:** compare observed rates over time for Doubao and ChatGPT; switch mention/recommendation/citation without leaving the chart. Points expose platform, date, rate, numerator, and denominator by pointer or keyboard. Display percentages on a shared 0–100% axis.
4. **Platform comparison:** show a platform identity, percentage, proportional bar, numerator/denominator, and pending verification count. DeepSeek shows “— / no valid samples / untested,” never 0%.
5. **Operational output:** enabled questions, content records, verified publications, and outstanding tasks. Keep these separate from outcome measures.
6. **Work detail:** concise pending-work and recent-content lists below the analytical content.

### Measurement contracts

| Measure | Numerator | Denominator |
| --- | --- | --- |
| Brand mention rate | Valid natural-question answers mentioning the brand | All valid natural-question answers |
| Brand recommendation rate | Valid natural-question answers positively recommending the brand | All valid natural-question answers |
| Own-source citation rate | Valid answers citing an owned brand website | All valid answers |
| Valid sample count | Verified valid answers | Count, not a percentage |

Aggregate numerators and denominators before calculating a combined rate; never average platform percentages. Unknown and pending answers are excluded from valid denominators. Compare the preceding equal-length window only when a comparable window exists; label differences in percentage points. Do not combine incompatible source types, question versions, session modes, or network conditions in production comparisons. Observed changes alone do not establish that GEO work caused the change.

The prototype's synthetic records all represent natural questions under one consistent condition. `dashboard.js` derives KPI values, trend points, platform comparisons, and monitoring counts from those same records. Operational output measures use separate clearly labelled fictional examples. No production API is contacted.

## Question library

- Use a flat, full-width collection: heading, one compact search/filter toolbar, table scroll region, and footer are direct siblings under the main page. No outer card or extra panel surrounds the collection. Expansion stays on demand.
- A single status filter replaces the redundant all/enabled/disabled/candidate tab strip. Trash is a small toolbar entry and a separate recoverable view, not another question status.
- Search, filters, row state selects, and row actions have transparent backgrounds and no permanent control boxes. Focus and hover still provide explicit affordances. Only the primary new-question action is filled.
- Table headers remain on the page canvas; use horizontal rules, a 56px row target, restrained text weights, and aligned columns rather than stacked surfaces or large padded bands.
- The title opens context and source details. Show brand and topic underneath.
- **Exactly two stored-question states:** enabled / disabled. Both the row select and status filter expose those two states only. Imported or newly saved questions default to disabled until explicitly enabled. Expansion suggestions remain outside the saved library until confirmed; provenance is not a third operational state.
- A change updates the row, active filters, and operational count; retain focus on the status control where the row remains in view. In a filtered view where the row disappears, move focus to a stable collection control during production integration.
- **Actions visibly include creation and deletion.** Delete has a trash icon and text and is not hidden behind a generic details menu.
- Delete opens a compact confirmation naming the question and explaining the consequence. It moves the question to the recoverable trash and stops future sampling eligibility. Existing answers, articles, and previously created tasks remain associated with their original versions.
- Trash has an explicit toolbar entry and restore action. Restore returns the question to disabled status. Bulk restore is supported in the prototype.
- Prototype state changes and deletion affect only in-memory fixtures and reset on page reload. This is stated in the resulting feedback.

## Shared component contract

The flat collection pattern applies to Customer questions, Content studio, AI monitoring, Publishing, Tasks, and Workspace settings, not just the question library.

- All routes use the same page-title scale, description spacing, secondary text actions, primary action treatment, reading gutter, and focus rules.
- Content, sampling runs, publications, and tasks share the same `collection()` renderer for the search/status toolbar, table, empty state, count, and footer. Question-specific selection, state editing, and recoverable deletion extend that common visual language.
- Lists have transparent headers, approximately 56px rows, horizontal dividers, dot-and-text statuses, and lightweight actions. No rounded outer table card or repeated inner title is added.
- The settings entry is a flat, divided index of configuration domains rather than four independent cards.
- Monitoring uses one aligned summary strip before the run list. Counts and connection states remain meaningful without extra card backgrounds.
- Dashboard measurements use one ruled strip; chart and platform sections use top dividers, shared section headings, and no enclosing cards. Operational lists below reuse the same density and unfilled statuses.
- Business workflow states remain domain-specific: the two-state question rule does not turn manuscript, publication, or task progress into enable/disable switches.
- Search and status filtering work in each collection without replacing the whole page or losing input focus. An empty result keeps the toolbar and table structure visible.

## Tokens and component rules

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#ffffff` | `#101113` |
| Navigation | `#f3f6fa` | `#141518` |
| Surface | `#ffffff` | `#191b1f` |
| Primary text | `#1f2937` | `#f0f1f3` |
| Secondary text | `#5c6878` | `#a4aab5` |
| Border | `#e2e7ee` | `#30333a` |
| Primary action | `#1d4ed8` | `#e5e7eb` |
| Selection/link | `#1d4ed8` | `#9bbcff` |
| Doubao series | `#3868cf` | `#91b5ff` |
| ChatGPT series | `#287f73` | `#70cfb9` |

Use 4/8/12/16/24/32 spacing, a 216px desktop sidebar, a 56px utility header, a 32px desktop gutter, 36px desktop controls, and 40–44px touch controls. Independent analytical panels may use one border; full-page collections use no enclosing card. Never wrap a bordered content surface in a second bordered surface. Containers must have a semantic, layout, scrolling, or interaction purpose rather than existing only to create another visual shell. Drawers and confirmations use elevation. Use tabular numbers and system sans fonts with Chinese fallbacks; no external font downloads.

Page titles are 24px, section titles 14–16px, reading text 13–14px, and compact controls/status text at least 12px. Secondary annotations may be 11px. Essential information cannot depend on color alone. Use native labels, visible focus, keyboard-accessible chart points, reduced-motion support, and locally scrollable wide tables. At narrower desktop sizes, hide the nonessential priority column before crowding row controls. On mobile the same destinations remain in a horizontally scrollable navigation strip; no destination is removed.

## Production integration

The revised preview is the current visual target. No further A/B/C selection is needed.

1. Apply tokens, unified primary navigation, persistent theme control, and shell to the existing `apps/workbench/src/public/` application, keeping authentication IDs and deep-link compatibility.
2. Build the dashboard from real verified measurements. Existing `monitor.mjs` fields provide natural-question counts, mentions, recommendations, and own citations; add a scoped time-series query if needed rather than displaying synthetic trend data in production.
3. Connect native question selects and explicit deletion/restoration to existing state and recoverable-trash APIs, including role permissions, failure recovery, focus retention, and optimistic-state rollback where appropriate.
4. Apply shared typography, statuses, forms, and collection rules across content, monitoring, publishing, tasks, settings, and authentication.
5. Verify real roles and empty/loading/error states, long Chinese records, keyboard paths, 1440/1280/1024/390 widths, and existing isolated regression tests. Visual verification must not trigger model calls, external sampling, or publication.

## Verification boundary

See [the verification record](verification.md). This directory is a reviewable design artifact. The actual frontend now uses this design. Authentication and write permissions retain their existing contracts. Browser verification uses an isolated in-memory database; external model execution, real sampling, publication and real business data are outside that verification scope.


### Implemented source contract

- `apps/workbench/src/public/style.css` owns the approved light/dark tokens and shared shell, sections, tables, tabs, forms, drawers and responsive rules. All seven work areas and the linked evidence surface use it.
- `apps/workbench/src/public/index.html` uses “GEO 工作台” as the only top-left product name. Settings is a peer navigation row. Appearance is controlled in the utility bar; `geo-theme` remembers the choice, with a one-time fallback to `geo-preview-theme`.
- `apps/workbench/src/public/app.js` aggregates existing metric numerators and denominators for the dashboard. Missing rate denominators display “—”. The trend uses verified natural answers, grouped by observation date in Asia/Taipei, for the last 14 dates with observations. It is an explicitly labelled descriptive aggregation across recorded conditions, not a matched before/after comparison or a causal claim. The original detailed condition-level report remains in AI monitoring.
- The production dashboard does not copy prototype fixture data, synthetic growth deltas or unobserved platforms. Trend records can be inspected as a table. The prototype retains its illustrative range and series controls; those controls are not represented as production capabilities.
- Question expansion is a collapsed supporting section. Row states and edit forms expose only active/disabled. Legacy `candidate` records are rendered as disabled without mutating historical provenance. New forms default to disabled; legacy import APIs continue to create inactive candidates internally.
- Operational manuscript, publication, task and fact verification states retain their domain semantics.

### Binary question query

`GET /api/questions/page?enabled=0` and `GET /api/questions/export?enabled=0` use the same server-side scope in `apps/workbench/src/questions.mjs`.

| Input | Result |
| --- | --- |
| `enabled=0` | Both legacy `candidate` and `disabled` questions, excluding trash unless `deleted=1` |
| `enabled=1` | Only `active` questions |
| Omitted | Existing filtering behaviour |
| Other value | HTTP 400 validation error |
| `status=disabled` | Existing exact status filter remains unchanged |

Enabled filtering combines with brand, kind, search, priority, deletion and date scope before pagination and export. The UI maps its disabled filter to `enabled=0`; status mutations still POST only `active` or `disabled` to the existing status endpoint. Permissions, soft deletion, restore-as-disabled and existing answer/article/task history remain enforced by existing APIs.

Regression checks live in `apps/workbench/src/tests/design-system.test.mjs`: weighted aggregation, zero denominators, pending-answer exclusion, Taipei date boundaries, binary row controls, legacy-state preservation and server-side pagination.
