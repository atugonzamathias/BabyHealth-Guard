# Implementation Reconciliation

**Reconciled:** 7 December 2026

This document records the implemented system as of the reconciliation date and
is the authoritative summary for other documentation in this folder.

## Active implementation

| Area | Implemented system |
|---|---|
| Web dashboard | Next.js and TypeScript in `frontend/src/`, with Firebase staff authentication and server-side API routes |
| Mobile application | Flutter in `mobile/`, with Firebase Authentication and Cloud Firestore |
| Data and identity | Firebase Authentication and Cloud Firestore |
| SMS | Africa's Talking integration with normalized Uganda numbers, provider logs, delivery callbacks, and one-segment message limits |
| USSD | Public Africa's Talking callback route with visit requests and danger-sign workflows |
| Appointments | Server-authenticated create/update routes and optional external reminder scheduler |
| Emergency triage | Facility-scoped alerts, acknowledgement, referral, SMS notification, and resolution audit |
| Reports | Dashboard operational analytics and authorized partner-report exports |
| Newborn image screening | FastAPI/Python ML service with Next.js proxy and Flutter/web callers |
| Revenue | Flutterwave checkout/webhook, subscriptions, grants/contracts, vouchers, and partner reporting |

## Legacy and unimplemented areas

- `mobile/` is the active mother application; the HTML preview and demo dashboard
  are not the active mobile architecture.
- `frontend/` is the active health-worker dashboard.
- The Java/Spring/PostgreSQL project and `server.py` in-memory demo are retained
  as legacy/migration references. They are not used by the active Next.js or
  Flutter flows.
- Firestore persistence is disabled in the mobile application. Claimed offline
  behavior requires a durable local queue, conflict policy, and recovery tests.
- Clinical thresholds and emergency guidance require local clinical approval.
  The image-screening output is experimental and is not a diagnosis.
- No service should claim a guaranteed SMS/USSD delivery, dispatch, or emergency
  response. A completed SMS or USSD request is only provider acceptance unless a
  delivery callback confirms a later status.

## Formal documents

The following formal documents were reconciled and include an implementation
status appendix:

- `BabyHealthGuard_Project_Proposal(1).docx`
- `Business_Case_and_Feasibility_Study.docx`
- `Business_and_Sustainability_Plan.docx`
- `PROJECT_REPORT_organised_diagrams.docx`
- `SRS.docx`
- `SRS.md`

Proposed product and business capabilities are still marked as proposals or
target requirements where implementation, clinical approval, or commercial
validation has not been evidenced.
