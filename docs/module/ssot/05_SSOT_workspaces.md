# SSOT - workspaces Module

**Module:** `workspaces`

## 1. Purpose and boundary

Workspaces owns project-delivery clients, general delivery projects, project membership, and project activities. A Workspace Client purchases project/delivery services and is a different entity from a Hire Client, which purchases recruitment or staffing services. Neither client type is reused by the other module.

Workspaces does not own employee identity or Scrum execution. It references canonical Employees. Work items and time logs remain stored in the existing work tables, while nullable workspace links make Workspaces their delivery context.

## 2. Canonical hierarchy

`Workspace Client -> Project -> Members + Activities`

- one client has many projects
- one project belongs to one client
- one project has exactly one manager
- a project manager is automatically an active project member
- a project has many active or removed members
- a project has many activities
- activities are project work areas, not tasks and not audit events

## 3. Access and panels

Tenant admin (`/app/workspaces`) has tenant-wide governance: client CRUD, all-project CRUD, manager correction, membership correction, activity correction, archive/restore, and all tenant views.

ESS (`/ess/workspaces`) is operational:

- a normal employee sees only projects with active membership
- a manager sees projects they manage or actively belong to
- manager capability is derived from at least one active direct report
- only a manager may create an ESS project
- an ESS-created project assigns that manager as project manager and member
- a manager may mutate only projects they manage
- ordinary members have read-only project, member, and activity access
- ESS clients are read-only and visible only through accessible projects
- an employee with no membership has no Workspaces navigation; a manager retains access to create a project

Every rule is enforced in the service layer. Panel or hidden-button state is never authorization.

## 4. Entities

### Workspace Client

Fields: tenant, unique tenant client code, display/legal name, description, industry, website, primary email/phone, status (`prospect`, `active`, `inactive`, `archived`), creator, timestamps, archive timestamp. Client children include contacts.

### Project

Fields: tenant, client, unique tenant project code, name, description, type, delivery model, status (`draft`, `planned`, `active`, `on_hold`, `completed`, `cancelled`, `archived`), priority (`low`, `medium`, `high`, `critical`), dates, manager employee, creator, timestamps, archive timestamp.

### Project member

An active tenant employee plus optional note. No allocation, role, availability, or assignment-date semantics exist in v1. Removal is soft and auditable. Duplicate active membership is forbidden.

### Project activity

Fields: project, name, description, status (`planned`, `in_progress`, `completed`, `on_hold`, `cancelled`), optional note, creator, timestamps, archive timestamp.

## 5. Work item integration contract

Work items may link to `workspace_project_id` and `workspace_activity_id`; categories may be mapped to a workspace activity. Derived activity output includes distinct assigned members, task count, completed task count, completed-task time, open issues, and latest work update. Work Management remains available as a linked operational surface: tenant users receive tenant-wide data, while ESS users receive only their allocated tasks (and managers' separate direct-report view).

Completed-task time is the sum of logs belonging only to tasks whose current status is completed. Pending, in-progress, on-hold, cancelled, or reopened tasks contribute zero. No completion percentage is canonical or stored by Workspaces.

## 6. HTTP surfaces

Tenant and ESS route families call the same service layer:

- `GET/POST /api/tenant/workspaces/clients`
- `GET/PATCH /api/tenant/workspaces/clients/[clientId]`
- `GET/POST /api/tenant/workspaces/projects`
- `GET/PATCH /api/tenant/workspaces/projects/[projectId]`
- `POST /api/tenant/workspaces/projects/[projectId]/members`
- `PATCH/DELETE /api/tenant/workspaces/projects/[projectId]/members/[memberId]`
- `POST /api/tenant/workspaces/projects/[projectId]/activities`
- `PATCH/DELETE /api/tenant/workspaces/projects/[projectId]/activities/[activityId]`
- equivalent authorized operational surfaces under `/api/ess/workspaces/...`

## 7. Invariants

- every row is tenant-scoped
- all referenced client, project, employee, membership, and activity rows belong to the resolved tenant
- Hire Clients and Workspace Clients are never interchangeable
- project code and client code are unique within a tenant
- archived clients cannot receive new projects
- removed project members retain history
- project manager must be an active employee and active member of the project
- ordinary ESS employees cannot create or mutate projects
- managers cannot manage other managers' projects merely because they have direct reports
- Workspaces never stores task totals or time totals as canonical fields
