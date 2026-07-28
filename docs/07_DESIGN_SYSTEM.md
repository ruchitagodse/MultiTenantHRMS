# Stage 07 - Design System
## UJustGrow Workspace UI Contract

**Status:** Active  
**Project:** UJustGrow

## 1. Purpose
This document defines the shared visual and layout system for platform and tenant workspaces.

It is the UI source of truth for:
- global design tokens
- shared shell and navigation behavior
- page pattern usage
- brand color application rules

## 2. Visual Direction
- hybrid system:
  - dashboard and overview pages lean toward the denser SaaS composition style
  - detail and settings pages lean toward the calmer form-heavy style
- white-first workspace base
- brand-neutral surfaces by default
- accent-only brand application in v1

## 3. Color Rules
Base surfaces:
- app background
- panel background
- elevated card background
- border
- primary text
- muted text

Brand colors apply only to:
- primary buttons
- active nav states
- active tabs
- KPI accents
- status or highlight chips
- selected controls

Brand colors must not tint full page backgrounds in v1.

## 4. Typography Rules
- operational UI uses a strong sans-serif system
- serif or editorial accents are not used on admin workflows
- headings should be clear and compact rather than decorative
- forms, tables, and nav should optimize for scan speed

## 5. Shared Shell Rules
Platform and tenant workspaces must use the same shell mechanics:
- grouped left navigation
- submenu expand and collapse
- full sidebar collapse and expand
- compact icon-first rail when collapsed
- top header with title, subtitle, and optional actions
- responsive mobile drawer behavior

State rules:
- desktop default is expanded
- collapsed state persists per browser session
- active parent highlights when a child route is active

## 6. Page Pattern Rules

### Dashboard / Overview Pattern
Use for:
- platform dashboard
- tenant workspace home
- future attendance overview
- future leave overview

Characteristics:
- KPI cards first
- summary and activity content below
- faster at-a-glance scanning

### Management List Pattern
Use for:
- departments
- users and access
- employees
- future leave, holiday, and document lists

Characteristics:
- page header + primary action
- structured white list panels
- inline row actions
- optional side guidance panel

### Detail / Form Pattern
Use for:
- organization settings
- future employee detail view
- future policy and document detail pages

Characteristics:
- calmer field grouping
- optional right context rail
- less visual density than dashboards and lists

## 7. Navigation Model

### Tenant Navigation
- Hire
- Work
  - Dashboard
  - Employees
  - User Access
  - HR Policies
  - Attendance
  - Leave
  - Payroll
- Workspaces
- Grow
  - Performance Review
- Exit
- System
  - Company Info
  - Offices
  - Department
  - Job Titles
  - Employee Bands
  - Work Schedule
  - Holidays
  - Payroll Settings

Navigation guidance for reusable HR master data:
- keep reusable catalogs such as `Job Titles`, `Employee Bands`, `Work Schedules`, and comparable setup records inside the tenant `System` workspace
- keep day-to-day processing such as employee operations, payroll runs, attendance actions, and approvals inside `Work` navigation
- when a setup record is referenced by another module, the owning master still stays in setup navigation rather than moving into the consuming workflow

### Platform Navigation
- Overview
- Tenants
  - List tenants
  - Create tenant
  - Onboarding status
- Control
  - Roles
  - Audit and governance

## 8. Implementation Rule
Code implementing workspace UI must follow this document and the active module SSOTs together.

If the shell, tokens, or page-pattern behavior changes materially, update this file in the same change.
