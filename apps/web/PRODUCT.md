# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three groups, equally important on desktop and on phones (confirmed by the owner):

- **Field inspector** (Central Java ESDM office): on site, checking a lead. Needs the map, the lead's details and the feedback form.
- **Government office user** (Semarang City revenue agency, regulator, planner): checks a regency's account, the tax gap, or which blocks should get pipes first.
- **Judge or visitor**: opens a link to see what AquiFair is and whether its numbers can be trusted.

## Product Purpose

Shows who pumps groundwater, who pays, and where pipes should replace pumps in sinking Central Java. Success is a reader who can tell declared from estimated use, see the uncertainty, and trace every number to its source.

## Positioning

It sets officially declared abstraction beside an independently validated estimate, as a range, and prices the difference with the official tariff. Every number carries its evidence label.

## Capabilities and Constraints

- Four modules: Accounts, Leads, Pipes, Methods. Roles: public, regulator, inspector, planner. Lead locations are shown to inspectors only.
- Evidence labels: Official, Measured, Validated, Calculated, Weak source, Scenario, Missing. Their meaning must survive any restyle.
- No weighted lead score and no invented numbers. Unavailable values show as a dash or with the backend's reason.
- Figures, wording and features are fixed for the redesign.
- Legacy Groundtrace routes (/audit, /planner, /runs, /compare, /story, /sheet, /validation) are out of scope and stay desktop-only.

## Brand Commitments

Name AquiFair; existing logo files in `public/` (blue water layers, orange sun band).

## Evidence on Hand

Backend data in `apps/backend/data`, with sources at `/methods`. No testimonials, customers or adoption figures exist; do not invent them.

## Product Principles

1. A range is the answer, never a single "lost revenue" number.
2. A lead is a reason to visit, not a finding.
3. Say what is missing instead of filling the gap.
4. Nothing important may depend on hover or a large screen.

## Accessibility & Inclusion

Text contrast of at least 4.5:1, 44 px touch targets on phones, keyboard access. Evidence labels and map classes never rely on colour alone.
