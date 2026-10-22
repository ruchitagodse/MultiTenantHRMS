# Work management workspace architecture

## Current structure

The route is a server-rendered Next.js entry point at `src/app/ess/work-management/page.tsx`. It loads the authenticated workspace payload on the server and hands it to the client workspace for interactive filtering, task mutations, and detail views.

The client workspace now delegates reusable UI responsibilities to:

- `work-management-workspace.tsx` — client orchestration boundary for the workspace workflow.

- `work-management-modal.tsx` — focus-trapped modal shell.
- `reviews-view.tsx` and `categories-view.tsx` — top-level views.
- `task-list-item.tsx` — task queue row/card.
- `task-detail-overview.tsx`, `task-review-history.tsx`, `task-time-log-history.tsx`, and `task-activity-history.tsx` — selected-task sections.
- `task-detail-actions.tsx` — reassignment and archive actions.
- `review-submission-modal.tsx`, `category-modal.tsx`, and `hold-task-modal.tsx` — isolated forms.
- `work-management.utils.ts` — date, time, status, priority, and ribbon formatting.
- route `loading.tsx` and `error.tsx` — App Router loading and recovery states.

### Current repository tree

```text
src/app/ess/work-management/
├─ page.tsx                         server route entry
├─ loading.tsx                      route loading UI
└─ error.tsx                        route error recovery UI

src/components/ess/
└─ work-management-workspace.tsx    client orchestration and page composition

src/components/ess/work-management/
├─ work-management.api.ts           shared JSON request helper
├─ work-management.actions.ts       typed mutation API functions
├─ work-management.utils.ts         formatting and display helpers
├─ work-management-modal.tsx        modal shell and focus behavior
├─ use-work-management-controller.ts shared UI/detail/pagination controller
├─ use-work-management-derived-state.ts task/review view models and filters
├─ use-work-management-mutations.ts mutation orchestration helpers
├─ use-work-management-actions.ts   pending/error mutation runner
├─ use-workspace-loader.ts           workspace loading
├─ use-task-detail-loader.ts         selected-task loading
├─ use-task-pagination.ts            task pagination
├─ use-task-queue-filters.ts         queue filter state
├─ use-work-management-ui-state.ts  modal/UI state
├─ use-task-detail-state.ts          selected task state
├─ task-queue-panel.tsx              queue layout
├─ task-queue-items.tsx              queue item mapping
├─ task-list-item.tsx                task row/card
├─ task-focus-panel.tsx              detail panel shell
├─ task-focus-header.tsx             detail header/actions
├─ task-detail-container.tsx         detail content composition
├─ task-detail-overview.tsx          detail overview
├─ task-detail-actions.tsx           detail actions
├─ task-review-history.tsx            review history
├─ task-time-log-history.tsx          time-log history
├─ task-activity-history.tsx          activity history
├─ task-action-modal-group.tsx        status/time/completion/reassignment modals
├─ task-form-modal.tsx                create/edit task form
├─ category-modal.tsx                 category form
├─ hold-task-modal.tsx                hold task form
├─ review-submission-modal.tsx        review submission form
├─ reviews-view.tsx                   reviews list
└─ categories-view.tsx                categories list
```

### Current responsibility split

The route owns the server entry and initial payload. The workspace component still owns the client page composition, remaining form state, lifecycle effects, and some mutation-specific validation. Extracted modules own reusable UI, request definitions, derived task/review data, pagination, detail loading, and several mutation families.

## Refactor plan and status

The target is a thin page composition component. The page should compose the queue, selected-task detail, reviews/categories views, and modal groups; state, data loading, filtering, and mutations should live in focused hooks and modules.

### Completed

- [x] Extract task queue and task detail presentation components.
- [x] Extract task form, category, hold, review, and action modal groups.
- [x] Add shared API/action modules for work-management requests.
- [x] Add reusable workspace, task-detail, pagination, filter, UI-state, and mutation runner hooks.
- [x] Add route-level `loading.tsx` and `error.tsx` boundaries.
- [x] Add controller hook for shared filters, UI state, task detail state, pagination, and task-detail loading.
- [x] Extract derived workspace state: active tasks, task statistics, project/category/assignee options, and bucket categories.
- [x] Extract review filtering and task filtering/sorting.
- [x] Extract archive, status, time-log, reassignment, and review mutation orchestration.

### Current level

The refactor is at the controller/derived-state stage. The page is still a client orchestration component, but its largest pure-computation sections and several mutation families have been moved out. The page is approximately 2,325 lines, down from the original roughly 4,800+ lines. It is functional and can be paused safely at this stage.

### Remaining checklist

- [ ] Move task create/update validation and submission into the mutation hook.
- [ ] Move category update submission into the mutation hook.
- [ ] Move hold, completion, and status-modal workflows into the mutation hook.
- [ ] Move workspace refresh, URL task loading, selection cleanup, and focus/scroll restoration into the controller.
- [ ] Group remaining form state into task, action, and review state hooks.
- [ ] Reduce the page to a composition layer of roughly 700–1,000 lines.
- [ ] Add focused tests for filtering, task selection, mutation refresh, review actions, and modal state transitions.
- [ ] Run a full project TypeScript/build check and separate existing service-level failures from UI refactor failures.

### Target module boundaries

```text
work-management/page.tsx                 server entry and initial payload
work-management-workspace.tsx            page composition only
use-work-management-controller.ts        state, loading, selection, lifecycle
use-work-management-derived-state.ts     task/review view models and filtering
use-work-management-mutations.ts         task/category/status/time/review actions
task-form-state.ts                       task form and validation state
task-action-state.ts                     status/time/hold/completion state
review-state.ts                          review modal and comment state
work-management.actions.ts               typed API operations
work-management.utils.ts                 pure formatting/helpers
```

## Next.js effectiveness architecture

The component decomposition above improves maintainability, but it is not the final performance architecture. The page should progressively move toward a server shell with focused client islands.

### Target data flow

```text
src/app/ess/work-management/page.tsx     Server Component
  ├─ authenticate and authorize
  ├─ fetch lightweight workspace summary
  ├─ render the stable page shell
  └─ stream interactive sections through Suspense

Client islands
  ├─ task-queue-client.tsx               filtering, selection, pagination
  ├─ task-detail-client.tsx              selected task interactions
  ├─ review-panel-client.tsx             review-only interactions
  └─ modal-coordinator-client.tsx        modal state and forms

Server data/mutations
  ├─ workspace-summary query              cached summary data
  ├─ task-detail query                   fetched on selection
  ├─ Server Actions or route mutations    writes and authorization
  └─ revalidateTag/revalidatePath        targeted cache invalidation
```

### Next.js migration checklist

- [ ] Keep authentication, authorization, and initial summary loading in the Server Component route.
- [ ] Reduce the initial payload to summary data, counts, projects, and the first task page.
- [ ] Load task detail on demand instead of embedding all detail data in the initial payload.
- [ ] Replace broad client `requestJson` mutation flows with Server Actions or focused mutation endpoints.
- [ ] Replace full workspace reloads after writes with `revalidateTag`/`revalidatePath` or targeted client cache updates.
- [ ] Split the current client workspace into queue, detail, review, and modal client islands.
- [ ] Add `Suspense` boundaries so the task detail and review sections stream independently.
- [ ] Keep modal-heavy surfaces dynamically loaded only when opened.
- [ ] Move shareable filters and selected task state into URL search parameters where appropriate.
- [ ] Measure the migration with server response time, initial JavaScript size, hydration time, and task-detail request latency.

The current refactor is groundwork for this migration. Component extraction should finish first, then the data-flow migration should be done incrementally so server authorization and existing behavior remain intact.

## Next.js responsibilities

Server-only authentication and initial data loading remain in the route. The client boundary is limited to the interactions that require browser state. The route-level loading and error boundaries allow the shell to render progressively and recover without a full navigation.

Mutations still use the existing JSON endpoints so this refactor remains behavior-preserving. The next safe performance step is to replace full workspace reloads after mutations with targeted cache invalidation or server actions, then split the initial workspace payload into a small summary payload and on-demand task-detail requests.

## Performance impact

The extracted components do not add network requests or duplicate data fetching. They reduce the amount of JSX that is reconciled at the root and make memoization boundaries possible. The largest runtime gain will come from the follow-up data-flow work: avoiding full workspace reloads and reducing notification/project query fan-out. The new route loading boundary improves perceived latency while the server payload is being resolved.

## Verification

`git diff --check` and the work-management TypeScript checks pass for the current slices. Full-project TypeScript still has unrelated service-level failures. ESLint also reports pre-existing compact-component/style issues in the extracted files; those should be cleaned up separately from the architectural extraction.
