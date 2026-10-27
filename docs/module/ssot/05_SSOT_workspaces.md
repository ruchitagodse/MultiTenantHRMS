# SSOT - workspaces Module
## Status: Implemented (owner-confirmed 10-Aug-2026; status added, previously unlabeled)

**Module:** `workspaces`

## 1. Purpose and boundary

Workspaces owns project-delivery clients, general delivery projects, project membership, and project work categories. A Workspace Client purchases project/delivery services and is a different entity from a Hire Client, which purchases recruitment or staffing services. Neither client type is reused by the other module.

Workspaces does not own employee identity or Scrum execution. It references canonical Employees. Work items and time logs remain stored in the existing work tables, while nullable workspace links make Workspaces their delivery context.

## 2. Canonical hierarchy

`Workspace Client -> Project -> Members + Activities`

- one client has many projects
- one project belongs to one client
- one project has exactly one manager
- a project manager is automatically an active project member
- a project has many active or removed members
- a project has many work categories
- categories are the project activity classification used by tasks

## 3. Access and panels

Tenant admin (`/app/workspaces`) has tenant-wide governance: client CRUD, all-project CRUD, manager correction, membership correction, category correction, archive/restore, and all tenant views.

ESS (`/ess/workspaces`) is operational:

- a normal employee sees projects with active membership or an active Workspace-linked work-task assignment
- a manager sees projects they manage or actively belong to
- manager capability is derived from at least one active direct report
- only a manager may create an ESS project
- an ESS-created project may assign its creator or one of the creator's active direct reports as project manager; the selected manager is automatically a project member
- a manager may mutate only projects they manage
- ordinary members have read-only project, member, and category access
- any active project member may create a task within a project they actively belong to; this does not grant project, membership, or category-management rights
- any active project member may assign a new task to any other active member of that same project; the creator does not need to be the project manager. Employees outside the project are never valid assignee options
- reassigning an existing task remains limited to the project manager, tenant admin, or the active line manager of the current assignee
- when a member is added to a project, the system also adds that active employee's active line-manager chain as project members, continuing upward until no line manager remains; automatically added managers are not default task members
- a project manager may grant an active project member category-management permission; that delegated member may create, edit, archive, and copy categories for the project, but cannot mutate the project or its membership unless they are also the project manager
- the project-creation member field is a checkbox multi-select dropdown; its selected active employees are added to the project and it does not configure default task assignees
- in ESS project creation, the logged-in line manager is omitted from the project-member checkbox list because the selected project manager and each selected direct report bring their reporting chain into the project automatically
- a project manager may configure one or more active project members as default task members later; when a new task has no explicit assignee, the earliest configured default member with login access is assigned
- ESS clients are read-only and visible only through accessible projects
- an employee with no membership has no Workspaces navigation; a manager retains access to create a project
- Work Management is a child of the Workspaces navigation; tenant users see all tenant work, while ESS users see only allocated work items

Every rule is enforced in the service layer. Panel or hidden-button state is never authorization.

## 4. Entities

### Workspace Client

Fields: tenant, unique tenant client code, display/legal name, client type (`prospect`, `customer`), description, industry, website, primary email/phone, status (`prospect`, `active`, `inactive`, `archived`), creator, timestamps, archive timestamp. Client children include contacts.

### Project

Fields: tenant, client, unique tenant project code, name, description, type, delivery model, status (`draft`, `planned`, `active`, `on_hold`, `completed`, `cancelled`, `archived`), priority (`low`, `medium`, `high`, `critical`), dates, manager employee, creator, timestamps, archive timestamp.

### Project member

An active tenant employee plus optional note. No allocation, role, availability, or assignment-date semantics exist in v1. Removal is soft and auditable. Duplicate active membership is forbidden.

### Project category

Fields: project, name, category type (`presales`, `work`), description, creator, timestamps, and archive timestamp. Every new category belongs to exactly one project. Tasks inherit the category type through their category relationship.

## 5. Work item integration contract

Assignment rule: any active project member may create a project task and assign it to any active member of that same project. The creator does not need to be the project manager, and employees outside the project are not valid assignees. Reassigning an existing task remains limited to the project manager, tenant admin, or the active line manager of the current assignee.

Work items link to `workspace_project_id` and use Workspace Category as their project activity classification. Work Management remains available as a linked operational surface: tenant users receive tenant-wide data, while ESS users receive only their allocated tasks and accessible project work. Active project members may create project tasks and assign them only to active members of that project.

New tasks must select a Workspace project and category. The category is the project activity classification. Existing legacy tasks may remain unlinked until migrated manually through task edit; task IDs, time logs, and event history are preserved.

Completed-task time is the sum of logs belonging only to tasks whose current status is completed. Pending, in-progress, on-hold, cancelled, or reopened tasks contribute zero. No completion percentage is canonical or stored by Workspaces.

## 6. HTTP surfaces

Tenant and ESS route families call the same service layer:

- `GET/POST /api/tenant/workspaces/clients`
- `GET/PATCH /api/tenant/workspaces/clients/[clientId]`
- `GET/POST /api/tenant/workspaces/projects`
- `GET/PATCH /api/tenant/workspaces/projects/[projectId]`
- `POST /api/tenant/workspaces/projects/[projectId]/members`
- `PATCH/DELETE /api/tenant/workspaces/projects/[projectId]/members/[memberId]`
- `POST /api/tenant/workspaces/projects/[projectId]/categories`
- `PATCH/DELETE /api/tenant/workspaces/projects/[projectId]/categories/[categoryId]`
- equivalent authorized operational surfaces under `/api/ess/workspaces/...`

## 7. Invariants

- every row is tenant-scoped
- all referenced client, project, employee, membership, and category rows belong to the resolved tenant
- Hire Clients and Workspace Clients are never interchangeable
- project code and client code are unique within a tenant
- archived clients cannot receive new projects
- removed project members retain history
- project manager must be an active employee and active member of the project
- default project members must be active members of the project; removed members cannot receive new default assignments
- ordinary ESS employees cannot create or mutate projects
- delegated category managers may mutate only project categories within projects where the permission is active
- managers cannot manage other managers' projects merely because they have direct reports
- Workspaces never stores task totals or time totals as canonical fields
