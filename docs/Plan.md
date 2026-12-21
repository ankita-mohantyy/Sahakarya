## Sahakarya: Project Execution Plan and Build Specification

Team: Ctrl Z Climate (Ref ID: HED8-REIM-369295), Dayananda Sagar College of Engineering,

Bengaluru

Event / Track: RE:IMAGINE 2026 (HED 8.0), Track RE:THINK, Challenge PS-03-C "From

Ownership to Access"

Document purpose: A complete, code-ready specification of the Round 2 prototype, written so it can be pasted into an AI coding assistant (e.g. ChatGPT) to generate the code stage by stage.

## How to read this document

- Items marked [DOSSIER] come directly from the Round 1 proposal.

- Items marked [PROPOSED] are suggested design decisions that fill gaps the dossier left open. Change them freely.

- Items marked [PLACEHOLDER] are numbers that must be validated before launch (the dossier itself says so).

## 1. Project Summary

## 1.1 One-line pitch [DOSSIER]

A neighbourhood platform to rent and lend everyday items, where every listing carries age information and a photo-based condition record, backed by a refundable deposit, handover/return photos and a trust score called ShareScore.

## 1.2 Problem [DOSSIER]

- Many products are bought for rare tasks and sit unused most of their lifetime.

- People moving out of rooms, flats or cities discard, cheaply sell or store usable items.

- New residents buy the same items again because they cannot find or trust a nearby sharing option.

## 1.3 Root cause [DOSSIER]

The absence of a trusted, structured access system. Buying nearby is easier than borrowing nearby; informal channels show no age, condition, price guidance or borrowing history; owners fear damage with no deposit or condition record; people moving out have no simple channel to pass items on.

## 1.4 Why existing options fall short [DOSSIER]

- WhatsApp groups and classifieds (OLX, Facebook Marketplace) help discovery but do not manage availability, condition, handover or return.

- Centralized rental services cover selected categories only and do not offer peer-supplied neighbourhood inventory.

- Our edge: a photo-based condition record per loan, age information, clear terms, and a move-out / move-in pathway.

## 1.5 Core innovation: the Trust Layer [DOSSIER]

Age information + condition photos + clear terms + refundable deposits + user history (ShareScore).


## 2. Users and Personas

| Persona | Description | Main needs |
| --- | --- | --- |
| Lender | Household or individual with idle items, | List quickly, earn money, |
|   | including people leaving a room or flat | protection from damage |
| Borrower | Neighbour needing an item temporarily | Find nearby items by date, |
|   |   | know condition, pay fairly |
| Mover (move-out) Student or professional leaving a |   | Fast way to pass items on |
|   | room/flat/city | instead of discarding |
| Newcomer (move- | Student or professional arriving in Bengaluru See what is available nearby |   |
| in) |   | instead of buying new |
| Reviewer/Admin A team member (manual in MVP) |   | Review damage claims and |
|   |   | disputes |

Target pilot community [DOSSIER]: Bengaluru students and movers, a small student or residential community.

## 3. Scope

## 3.1 In scope for the Round 2 MVP [DOSSIER]

- 1. Listings with photos, manufacturing date (age) and a condition checklist.

- 2. Area and date based search.

- 3. Booking with rental fee plus refundable deposit.

- 4. Handover (check-out) photo record by both sides.

- 5. Return check and photo record.

- 6. Deposit refund, or repair-cost deduction after a manually reviewed damage claim.

- 7. Ratings from both sides feeding ShareScore.

- 8. Move-out and move-in modes.

- 9. Basic impact dashboard.

- 10. Self-pickup only.

## 3.2 Explicitly out of scope for the first prototype [DOSSIER]

Delivery partners, shop inventory / hub drop-off, product trials, protection products, AI-based damage detection (claims are reviewed by a person).

## 3.3 Round 2 milestones [DOSSIER]

- Milestone 1: Clickable UI and data model (listings, booking, deposit).

- Milestone 2: Functional MVP (booking, deposit, photos, ShareScore).


- Validation milestone: Test with Bengaluru students and movers; compare willingness to share against local rental prices.

## 4. Functional Requirements

Each requirement has an ID so you can reference it in prompts (e.g. "implement FR-L2").

4.1 Accounts and profiles

- FR-A1 Sign up / log in using phone OTP or email. [PROPOSED]

- FR-A2 Profile: name, photo, area/locality, role flags (lender, borrower), join date.

- FR-A3 Every new user starts with a neutral ShareScore. [DOSSIER]

- FR-A4 Basic verification field (e.g. college email or phone verified badge). [PROPOSED]

## 4.2 Listings

- FR-L1 Lender creates a listing: title, category, description, 3 to 6 photos, manufacturing date or purchase year (age information), condition checklist, price per day, deposit amount, pickup area, availability calendar. [DOSSIER, partly PROPOSED]

- FR-L2 Condition checklist (simple, little typing): overall condition (Like new / Good / Fair), works fully (yes/no), visible scratches/dents (yes/no), missing parts (yes/no), notes (optional). [PROPOSED]

- FR-L3 Price guidance shown to the lender based on category (a suggested per-day range, editable). Starting placeholder is Rs 75/day. [PLACEHOLDER]

- FR-L4 Lender can pause, edit or delete a listing when it has no active booking.

- FR-L5 Move-out mode: the app suggests items worth listing (see 4.6).

4.3 Search and discovery

- FR-S1 Search by area (locality or pincode) and date range.

- FR-S2 Filter by category, price range, condition, ShareScore of lender.

- FR-S3 Only show items available for the full requested dates.

- FR-S4 Listing detail page shows photos, age, checklist, terms, lender ShareScore, price breakdown, availability calendar.

4.4 Booking and payment

- FR-B1 Borrower selects dates and sees the price breakdown (see section 7) before paying.

- FR-B2 Borrower pays rental fee + renter fee + refundable deposit at booking through a payment gateway.

- FR-B3 The deposit is held separately from the rental fee. [DOSSIER]

- FR-B4 Lender accepts or auto-accepts (configurable) a booking; declined bookings are fully refunded.

- FR-B5 Booking states: requested → confirmed → handed_over → returned → completed, plus cancelled, disputed. [PROPOSED]

- FR-B6 Cancellation policy: free before a cut-off (e.g. 24 hours before start), otherwise partial fee. [PROPOSED, PLACEHOLDER]


## 4.5 Handover and return (the trust layer)

- FR-H1 At handover both lender and borrower upload check-out photos of the item and confirm the condition checklist. [DOSSIER]

- FR-H2 At return the item is checked and return photos are uploaded by both sides. [DOSSIER]

- FR-H3 Photos are timestamped and stored immutably (cannot be replaced after submission; only appended). [PROPOSED]

- FR-H4 If no damage is recorded, the deposit is refunded automatically. [DOSSIER]

- FR-H5 If the lender raises damage, they must attach return photos that match the check-out photos. Claims without matching photos are not paid. [DOSSIER]

- FR-H6 A human reviewer (admin) reviews each damage claim in the MVP. If damage is verified against the condition record, repair costs can be deducted from the deposit. [DOSSIER]

- FR-H7 Terms exclude deliberate damage and loss from standard handling. [DOSSIER] (Treat as "flag for admin review".)

## 4.6 Move-out and move-in modes

- FR-M1 Move-out mode: user sets a move-out date and area. The app suggests items to list by prompting by category checklist (e.g. kettle, iron, study table, drill, cooler) and by items the user already owns on other listings. [DOSSIER, details PROPOSED]

- FR-M2 Option to mark items as "available from move-out date" or "pass on" (low price or free).

- FR-M3 Move-in mode: user sets arrival date and area; search shows nearby availability and surfaces items from users who are moving out soon.

- FR-M4 Notify move-in users when a matching item is listed nearby. [PROPOSED]

## 4.7 Ratings and ShareScore

- FR-R1 After completion, both sides rate the transaction. [DOSSIER]

- FR-R2 Ratings feed ShareScore. Only completed loans with photo records count, so two accounts cannot inflate each other's scores. [DOSSIER]

- FR-R3 See section 8 for the proposed ShareScore formula.

## 4.8 Impact dashboard

- FR-D1 After each completed loan, ask the borrower: "Would you otherwise have bought or newly acquired this item?" (Yes / No / Not sure). [DOSSIER]

- FR-D2 Dashboard shows shared transactions, repeat use, potential purchases avoided, estimated savings and estimated CO2e avoided. [DOSSIER]

- FR-D3 All estimates are labelled as estimates and the assumptions are shown. [DOSSIER]

- FR-D4 Formulas are in section 9.

## 4.9 Admin (manual operations for MVP)

- FR-X1 Admin queue of damage claims showing check-out photos next to return photos.

- FR-X2 Admin can approve full, approve partial (with amount) or reject a claim, with a reason.

- FR-X3 Admin can view disputes and booking history, and suspend accounts.


- FR-X4 Admin can edit category price guidance and CO2e/replacement-price assumptions.

## 5. Non-Functional Requirements

- Lightweight: no new hardware; works on a phone browser; users take photos with their phone camera. [DOSSIER]

- Photo-first, low typing for inclusive use. [DOSSIER]

- Mobile-first responsive UI, usable on low-end phones and slow connections (image compression before upload). [PROPOSED]

- Language: English first; keep all strings in a translation file so Kannada/Hindi can be added. [PROPOSED]

- Privacy: show only the locality, not exact address, until a booking is confirmed. Store phone numbers securely. [PROPOSED]

- Security: authenticated APIs, row-level access rules, input validation, signed upload URLs. [PROPOSED]

- Auditability: every booking state change and photo upload is logged with timestamp and actor.

- Honesty of metrics: impact numbers must always be labelled as estimates. [DOSSIER]

## 6. Recommended Technical Architecture [PROPOSED]

The dossier states only "a lightweight web/mobile platform". The following stack is a practical suggestion for a student team; swap parts as you like.


| Layer | Suggested choice | Why |
| --- | --- | --- |
| Frontend | Next.js (React) + TypeScript + Tailwind CSS, built | One codebase for web and |
|   | as a mobile-first PWA | phone, installable |
| Backend / DB Supabase (PostgreSQL, Auth, Storage, Row Level |   | Fast setup: auth, database and |
|   | Security) | image storage in one |
| API logic | Next.js API routes or Supabase Edge Functions | Booking, fee calculation, claim |
|   |   | handling |
| Payments | Razorpay in test mode (Orders for fees; pre- | Indian gateway; the dossier |
|   | authorization / manual capture or a ledger- | requires a gateway to hold the |
|   | simulated hold for the deposit) | deposit |
| Maps / area | Locality dropdown or pincode lists first; optional | Keeps MVP simple |
| search | PostGIS radius search |   |
| Image | Client-side compression, Supabase Storage, signed | Low data use on mobile |
| handling | URLs |   |
| Notifications | Email or WhatsApp-link sharing first; push later Minimizes scope |   |
| Hosting | Vercel (frontend) + Supabase cloud | Free tiers suitable for a pilot |

Alternative stack if the team prefers Python: FastAPI + PostgreSQL + React frontend.

## 6.1 Component overview

[Mobile/Web PWA]

|

v

[API layer: auth, listings, bookings, payments, claims, scores, impact]

|

v

[PostgreSQL] [Object storage] [Payment gateway (test mode)]

(photos)

^

|

[Admin panel: claims review, assumptions editor]

|

|

v

v


## 6.2 Suggested repo structure

```
sahakarya/
apps/web/ # Next.js app
app/ # routes (listings, search, booking, profile,
admin)
components/
lib/ # pricing.ts, sharescore.ts, impact.ts, supabase
client
supabase/
migrations/ # SQL schema + RLS policies
seed.sql # demo data
docs/
tests/
```

## 7. Pricing and Payment Logic

## 7.1 Illustrative model [DOSSIER, labelled "not a final price"]

The dossier's worked example, for a Rs 75/day item rented for 3 days:

| Line Base rental Renter fee Renter pays at booking Lender commission Lender earns Platform keeps | Calculation Amount Rs 75 x 3 days Rs 225 10% of rental Rs 23 (rounded from 22.5) 225 + 23 Rs 248 10% of rental Rs 23 (rounded from 22.5) 225 - 23 Rs 202 23 + 23 Rs 46 (before payment gateway fees) |
| --- | --- |
| Refundable deposit | Held separately Rs 1,000 |

The deposit is charged in addition to the Rs 248 and is not platform revenue.

## 7.2 Implementation rules [PROPOSED]

- Store all money as integers in paise to avoid floating point errors; round fees to the nearest rupee (or paise) consistently using one helper function.

- Fee percentages ( renter_fee_pct, lender_commission_pct) and default daily price live in a config table, not hard coded. They are placeholders that must be validated against local rental prices and gateway costs. [DOSSIER]

- Gateway fees are not modelled in the MVP; show a note in the admin view.


- Deposit amount is set per listing (default suggestion = a fraction of replacement price) and capped.

7.3 Reference function (spec for a unit test)

```
inputs: price_per_day, days, renter_fee_pct = 10, lender_commission_pct
= 10
rental = price_per_day * days
renter_fee = round(rental * renter_fee_pct / 100)
lender_commission = round(rental * lender_commission_pct / 100)
renter_total = rental + renter_fee # excludes deposit
lender_earnings = rental - lender_commission
platform_revenue = renter_fee + lender_commission
# Test: price_per_day=75, days=3 -> 225, 23, 23, 248, 202, 46
```

## 8. ShareScore Specification [PROPOSED, built on DOSSIER rules]

Dossier rules: new users start neutral; only completed loans with photo records count; ratings from both sides feed the score; two accounts must not be able to inflate each other's scores.

- 8.1 Proposed formula (0 to 100, neutral start = 50)

```
eligible_loans = completed loans that have BOTH check-out and return
photo records
For each eligible loan i for a user:
rating_i = other party's rating (1..5), normalised to 0..1 ->
(rating-1)/4
damage_i = 0 if no verified damage, 1 if verified damage by this user
(borrower)
late_i = 0 if returned/handed on time, 1 if late (borrower)
weight_i = 1 / (1 +
number_of_previous_eligible_loans_with_same_counterparty)
evidence = sum(weight_i)
raw = sum(weight_i * (rating_i - 0.5*damage_i - 0.2*late_i)) / evidence
# clamp 0..1
confidence = evidence / (evidence + 5) # grows slowly with real
history
ShareScore = 100 * (0.5 * (1 - confidence) + raw * confidence)
```

- A user with no eligible loans scores 50 (neutral).

- Repeated loans between the same two accounts have diminishing weight, which blocks easy mutual inflation.


- Show the score plus the number of completed loans, e.g. "ShareScore 72 (6 loans)".

- Keep the formula in lib/sharescore.ts with unit tests, and let admin tune constants.

## 8.2 Anti-gaming checklist

- No score change from loans without photo records.

- Diminishing weight for repeat counterparties.

- Rate limiting and admin flag for suspicious reciprocal bookings.

## 9. Impact Measurement Specification [DOSSIER method, PROPOSED constants]

## 9.1 Definitions

- Shared transaction: a completed loan.

- Potential purchase avoided: a completed loan where the borrower reports they would otherwise have bought or newly acquired the item. A completed loan does not automatically equal an avoided purchase. [DOSSIER]

- Estimated user savings = potential purchases avoided x average replacement price. [DOSSIER]

- Estimated CO2e avoided = potential purchases avoided x category CO2e factor (kg CO2e per new item). Factors are category-specific assumptions, always shown as estimates. [DOSSIER]

## 9.2 Dashboard metrics [DOSSIER]

- 1. Shared transactions (count)

- 2. Repeat use (items with more than one loan)

- 3. Potential purchases avoided (count)

- 4. Estimated savings (Rs)

- 5. Estimated CO2e avoided (kg)

## 9.3 Implementation notes [PROPOSED]

- Table category_assumptions(category, avg_replacement_price, co2e_kg_per_item, source_note).

- Populate with clearly labelled placeholder values and a "source / assumption" column; replace with researched values (published lifecycle data) before presenting numbers.

- Count "Not sure" answers as 0 avoided purchases (conservative) and show the split.

- Display a footer on the dashboard: "Estimates based on borrower self-reports and category assumptions."

## 10. Data Model [PROPOSED]

Core tables (PostgreSQL). Money in paise; timestamps in UTC.

```
users
id (uuid pk), name, phone, email, avatar_url, area_id, is_verified,
sharescore numeric default 50, eligible_loans int default 0,
is_suspended bool default false, created_at
```


```
areas
id, name, city, pincode, lat, lng
categories
id, name, suggested_price_min, suggested_price_max, default_deposit_pct
items (listings)
id, owner_id fk users, category_id fk, title, description,
manufactured_on date null, purchase_year int null, -- age
information
condition_overall enum('like_new','good','fair'),
checklist jsonb, -- works,
scratches, missing parts, notes
price_per_day_paise int, deposit_paise int,
pickup_area_id fk areas, status enum('active','paused','deleted'),
move_out_listing bool default false, available_from date, created_at
item_photos
id, item_id fk, url, kind enum('listing'), created_at
availability_blocks
id, item_id fk, start_date, end_date, reason enum('booked','owner_blocked')
bookings
id, item_id fk, borrower_id fk, lender_id fk,
start_date, end_date, days int,
rental_paise, renter_fee_paise, lender_commission_paise,
deposit_paise, status
enum('requested','confirmed','handed_over','returned',
'completed','cancelled','disputed'),
payment_ref, deposit_ref, created_at
condition_records -- append only
id, booking_id fk, stage enum('checkout','return'),
submitted_by fk users, checklist jsonb, notes, created_at
condition_photos
id, record_id fk, url, taken_at
damage_claims
id, booking_id fk, raised_by fk users, description, claimed_amount_paise,
status enum('open','approved_full','approved_partial','rejected'),
approved_amount_paise, reviewer_id fk users, reviewer_note, created_at,
resolved_at
```


```
ratings
id, booking_id fk, rater_id fk, ratee_id fk, stars int check 1..5, comment,
created_at
impact_responses
id, booking_id fk, would_have_bought enum('yes','no','not_sure'),
created_at
category_assumptions
category_id fk, avg_replacement_price_paise, co2e_kg_per_item, note
config
key, value -- renter_fee_pct, lender_commission_pct, cancellation
windows, etc.
audit_log
id, actor_id, entity, entity_id, action, payload jsonb, created_at
```

## 10.1 Key constraints

- Prevent overlapping bookings for the same item (exclusion constraint on date range or transaction-level check).

- A booking can move to completed only if both condition_records stages exist and have at least one photo each (this enforces the ShareScore rule).

- condition_records and condition_photos are insert-only (no update/delete policy).

- Row Level Security: users read/write their own profile and bookings; listings are publicly readable (limited fields); admin role bypasses for review.

## 11. API Surface [PROPOSED]

REST-style sketch (can be Next.js routes or Supabase RPC functions).

| Method Endpoint Purpose POST /api/auth/* Sign up / OTP login GET/PATCH /api/me Profile POST /api/items Create listing |
| --- |
| GET /api/items? Search available items area=&from=&to=&category=&min=&max= GET /api/items/:id Listing detail with price preview PATCH /api/items/:id Edit, pause, delete |


| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /api/uploads/sign | Signed URL for photo upload |
| POST | /api/bookings/quote | Price breakdown for dates (uses |
|   |   | pricing function) |
| POST | /api/bookings | Create booking and payment |
|   |   | order |
| POST | /api/payments/webhook | Gateway callback; marks booking |
|   |   | paid, holds deposit |
| POST | /api/bookings/:id/accept or | /decline Lender decision |
| POST | /api/bookings/:id/checkout | Submit handover record and |
|   |   | photos |
| POST | /api/bookings/:id/return | Submit return record and photos |
| POST | /api/bookings/:id/claim | Raise damage claim |
| POST | /api/bookings/:id/rate | Rating from either side |
| POST | /api/bookings/:id/impact | Borrower's "would you have |
|   |   | bought" answer |
| GET | /api/impact/summary | Dashboard numbers |
| GET | /api/movers/suggestions?area=&date= | Move-out / move-in suggestions |
| GET/POST | /api/admin/claims, /api/admin/claims/:id/ | Manual review |
|   | decision |   |

## 12. Screens and User Flows (Milestone 1: clickable UI)

## 12.1 Screen list

- 1. Landing / onboarding (choose "Lend", "Borrow", "I'm moving out", "I'm new here")

- 2. Sign up / login

- 3. Home with search (area + dates) and category chips

- 4. Search results (cards: photo, title, price/day, distance/area, ShareScore, age)

- 5. Listing detail (gallery, age, checklist, terms, calendar, price breakdown, "Book")

- 6. Booking checkout (fee breakdown + deposit line, pay)

- 7. My bookings (as borrower and as lender, with status chips)

- 8. Handover screen (guided photo capture + checklist confirm, both sides)


- 9. Return screen (guided photo capture, "no damage" or "raise claim")

- 10. Claim screen (attach matching photos, amount, description)

- 11. Rate and impact question screen

- 12. Create listing (photo-first, checklist, price guidance)

- 13. Move-out mode wizard (date, area, suggested items to list in bulk)

- 14. Move-in mode (arrival date, area, nearby availability)

- 15. Profile with ShareScore and history

- 16. Impact dashboard

- 17. Admin: claims queue, claim review (side-by-side photos), assumptions editor

## 12.2 Six-step journey [DOSSIER]

1 List item → 2 Search & book → 3 Pay fee + deposit → 4 Check-out photos → 5 Return check → 6 Rate & ShareScore

## 13. Execution Plan and Timeline [PROPOSED]

The dossier does not give dates, so this is a sprint plan in weeks. Compress or stretch to match the Round 2 deadline.


| Phase | Duration Deliverables |   | Done when |
| --- | --- | --- | --- |
| 0. Setup | Days 1 to | Repo, Supabase project, CI, design tokens, | App deploys "hello |
|   | 2 | environment config | world" |
| 1. Design and data | Week 1 | Figma or coded clickable UI for all | Team can click |
| model (Milestone 1) |   | screens; SQL schema and seed data | through the whole |
|   |   |   | journey |
| 2. Core marketplace Week 2 |   | Auth, listings with photos and checklist, | A lender can list; a |
|   |   | area/date search, listing detail | borrower can find it |
| 3. Booking and | Week 3 | Quote, booking, gateway test mode, | A test booking is |
| payments |   | deposit hold ledger, booking states | paid end to end |
| 4. Trust layer | Week 4 Handover/return photo flows, immutable |   | A full loan completes |
|   |   | records, claims, admin review, | with photo records |
|   |   | refund/deduction |   |
| 5. ShareScore and | Week 5 | Ratings, ShareScore, impact question, | Dashboard shows |
| impact |   | dashboard, move-out/move-in modes | real pilot data |
| 6. Hardening | Week 6 | Tests, RLS review, performance, | Checklist in section |
|   |   | accessibility, bug bash | 15 passes |
| 7. Pilot (validation | Weeks 6 | Onboard a small student/residential | Section 14 metrics |
| milestone) | to 7 | community; collect data | collected |
| 8. Demo prep | Final days Demo script, seeded demo data, pitch |   | Rehearsed demo |
|   |   | updates |   |

## 13.1 Suggested team split (5 members; adjust to strengths)

| Member (branch) | Suggested focus |
| --- | --- |
| M. Sai Shriya (BT) — team | Product owner, pilot coordination, impact methodology, pitch |
| lead |   |
| Ankita (CSE) | Backend, database, payments |
| Aakash Marigeri (CY) | Security, RLS, auth, anti-fraud and abuse checks |
| Shrreya Nivasini (BT) | Impact assumptions (CO2e and price research), user research, |
|   | content |
| Guruprasad (CSD) | Frontend, UI/UX, photo capture flows |


## 14. Validation and Pilot Plan [DOSSIER, details PROPOSED]

Goal: test willingness to share and compare the placeholder pricing with local rental prices.

- 1. Price check [DOSSIER]: collect local rental prices for 10 to 15 common items (e.g. drill, cooler, projector, trolley bag, iron, speaker) and compare with Rs 75/day placeholder and 10% fees.

- 2. Pilot community: one hostel block, PG cluster or apartment community with a small set of real items.

- 3. Survey questions: Would you lend? What deposit feels fair? Would you borrow instead of buy? What stops you?

- 4. Data to collect: number of listings, bookings, completed loans, claims raised and upheld, average rating, repeat use, "would have bought" responses.

- 5. Success signals (targets to set with the team, not from the dossier): e.g. X completed loans, a claim rate under Y%, majority of lenders willing to list again.

- 6. Report: publish all impact assumptions alongside results. [DOSSIER]

## 15. Testing and Acceptance Criteria [PROPOSED]

## 15.1 Automated tests

- Pricing: the 75/day x 3 days case yields 225 / 23 / 23 / 248 / 202 / 46.

- Booking overlap prevention.

- Booking cannot complete without both photo records.

- ShareScore: new user = 50; repeat counterparty weight diminishes; loans without photos ignored.

- Impact: "yes" counts as avoided purchase; "no" and "not sure" do not.

- Security: a user cannot read or modify another user's bookings; condition records cannot be edited after submission.

## 15.2 End-to-end acceptance scenarios

- 1. Happy path: list item, search, book, pay, hand over with photos, return with photos, deposit refunded, both rate, ShareScore updates, impact answer recorded.

- 2. Damage path: lender raises claim with matching photos, admin approves partial amount, deduction applied, remainder refunded.

- 3. Weak claim: claim without matching photos is not paid.

- 4. Move-out: user in move-out mode bulk-lists suggested items; a move-in user finds them.

- 5. Cancellation: declined booking refunds everything.


## 16. Risks and Mitigations

| Risk | Mitigation (from dossier unless marked) |
| --- | --- |
| Trust at launch: new users are neutral | Neutral start; only photo-backed completed loans count; |
|   | person reviews claims |
| Fake or inflated reputation | Photo requirement, diminishing weight for repeat pairs |
|   | [PROPOSED] |
| Logistics for bulky items | Self-pickup first; partner shop hubs (fee per leg, payer |
|   | undecided) then delivery partners later |
| Wrong pricing | Rs 75/day is a placeholder; compare with local rental |
|   | prices before launch |
| Legal and payment compliance | Use a payment gateway, clear terms, review applicable |
|   | rules before launch; terms exclude deliberate damage and |
|   | loss |
| Competition (OLX, Facebook | Edge: verified condition and peer-supplied |
| Marketplace, WhatsApp groups, category | neighbourhood inventory |
| rental apps) |   |
| Overstated impact | Self-reported purchase-avoided method, category |
|   | assumptions shown, all numbers labelled as estimates |
| Disputes outgrow manual review | Manual fallback in MVP; automate only after pilot |
|   | evidence |

## 17. Future Scope (after pilot evidence, not in Round 2) [DOSSIER]

- Partner shop hubs and delivery partners.

- Product trials and protection products.

- Shop inventory.

- Community subscription as an alternative to transaction fees.

- Community-managed shared inventories.

## 18. Staged Prompts for ChatGPT (copy and paste)

Tip: Paste this whole document first, then use the stage prompts below one at a time. Ask ChatGPT to output complete files, and test each stage before moving on.

## Context prompt (send first):

I am building "Sahakarya", a neighbourhood item rental and lending platform for Bengaluru students and movers. I will paste a full specification. Use Next.js (App Router) with


TypeScript, Tailwind CSS and Supabase (Postgres, Auth, Storage, RLS). Write complete, runnable files with file paths. Ask me before changing any requirement. Do not invent features outside the MVP scope. Here is the specification: [paste document]

## Stage 1: Database

Using section 10, write the Supabase SQL migration (tables, enums, indexes, a non- overlapping booking constraint, and RLS policies per 10.1), plus a seed.sql with 5 areas in Bengaluru, 6 categories, 3 users and 10 sample items.

## Stage 2: Pricing and business logic

Using sections 7 and 8, write lib/pricing.ts and lib/sharescore.ts with all money in paise, plus Jest/Vitest unit tests including the 75/day x 3 case.

## Stage 3: Auth and profile

Implement FR-A1 to FR-A4 with Supabase Auth and a profile page showing ShareScore and loan count.

## Stage 4: Listings and search

Implement FR-L1 to FR-L4 and FR-S1 to FR-S4: a photo-first create-listing form with client- side image compression and the checklist, and a search page filtering by area, date availability, category and price.

## Stage 5: Booking and payments

Implement FR-B1 to FR-B6 with Razorpay in test mode. Add a quote endpoint, order creation, a webhook handler, and a deposit ledger that records the hold, refund and deduction. Show the booking state machine from FR-B5.

## Stage 6: Handover, return and claims

Implement FR-H1 to FR-H7: guided photo capture screens, insert-only condition records, the rule that a booking can only complete when both stages have photos, damage claims, and the admin claim-review screen with side-by-side photos.

## Stage 7: Ratings, ShareScore, impact

Implement FR-R1 to FR-R3 and FR-D1 to FR-D4: rating screen, the "would you otherwise have bought this?" question, recalculation of ShareScore on completion, and the impact dashboard using the category_assumptions table. Label every estimate.

## Stage 8: Move-out and move-in modes

Implement FR-M1 to FR-M4 as two wizards with category-based item suggestions and nearby-availability search.

## Stage 9: Admin and hardening

Implement FR-X1 to FR-X4, then review all RLS policies and API routes for security problems, add input validation, and generate the end-to-end tests from section 15.2.

## 19. Open Decisions for the Team

These are left open in the dossier or by this plan and should be decided early.


- 1. Who pays for hub drop-off legs when they are introduced (dossier: "still open").

- 2. Final fee percentages and daily price defaults after the local price check.

- 3. How the deposit is physically held: gateway pre-authorization, or an escrow-style ledger in the pilot.

- 4. Cancellation and late-return penalties.

- 5. Whether lenders must manually accept bookings or can enable auto-accept.

- 6. Pilot community, size and start date.

- 7. Researched sources for category replacement prices and CO2e factors.

- 8. Which terms and conditions text to use, and a review of applicable rules before any real money is handled.

End of document.
