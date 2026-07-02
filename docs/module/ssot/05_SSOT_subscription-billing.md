# SSOT - subscription-billing Module
## Status: Planned

**Module:** `subscription-billing`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-facing subscription visibility and billing history surfaces.

It owns:
- current plan summary surfaces
- billing history surfaces
- upgrade plan picker UI contract
- checkout UI shell contract

It does not own:
- finalized payment gateway selection
- immutable billing engine rules
- external invoicing system of record

## 2. Planned Scope
Subscription-billing in the first pass will support:
- current plan card
- billing history table
- upgrade-plan CTA and plan comparison UI
- checkout shell that can remain provider-agnostic until a billing provider is approved

## 3. Data Ownership

Primary tables or records:
- `subscription_plans`
- `tenant_subscriptions`
- `billing_history` or equivalent provider-synced records

Exact storage shape is deferred until billing provider decisions are locked.

## 4. Interface Contracts

Required behaviors:
- `getCurrentSubscription(tenantId, ctx)`
- `listBillingHistory(tenantId, ctx)`
- `listUpgradePlans(ctx)`
- `startCheckout(input, ctx)` or provider-adapter equivalent

Planned tenant admin UI surfaces:
- `/app/settings/subscription`

## 5. Business Rules
- v1 may deliver UI-contract-first screens before the payment provider is finalized
- tenant admins may view only their own tenant subscription surfaces
- subscription UI must not imply a locked provider until one is approved

## 6. Failure Cases
- cross-tenant subscription lookup -> not found
- unavailable billing provider configuration -> safe placeholder or unavailable state
- unauthorized access -> forbidden

## 7. Audit Requirements
Audit events required for:
- checkout started
- plan selection changed
- subscription visibility accessed where billing compliance requires it

## 8. SSOT Rule
Subscription-billing code must remain compatible with the current deferred billing-backend decision. If a provider is selected, update this SSOT before coupling provider-specific logic into the module.
