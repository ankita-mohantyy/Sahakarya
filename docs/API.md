# Sahakarya API reference

This document describes the HTTP route handlers in `app/api`. Routes return JSON
unless noted otherwise. Dates use `YYYY-MM-DD`; monetary values use integer
Indian paise (100 paise = ₹1).

## Authentication and errors

Authenticated routes use the signed-in Supabase session cookie. Send requests
from the app with the browser's same-origin credentials; do not send a service
role key from a client. The Razorpay webhook is the exception: it authenticates
the raw request body with `x-razorpay-signature`.

Most errors have the shape:

```json
{ "error": "Readable explanation" }
```

In non-production environments, some errors also include a `debug` field.

Common status codes:

| Status | Meaning |
| --- | --- |
| `400` | Invalid or missing request data |
| `401` | Missing or invalid session |
| `403` | Signed in, but not allowed to perform this action |
| `404` | Resource is unavailable, not found, or intentionally hidden |
| `409` | Current resource state or requested dates conflict |
| `500` | Unexpected or database/payment-provider failure |

## Listings

### `GET /api/items`

Search active listings. All query parameters are optional.

| Parameter | Type | Description |
| --- | --- | --- |
| `areaId` | UUID | Filter by pickup area |
| `categoryId` | UUID | Filter by category |
| `startDate` | Date | Requested availability start; requires `endDate` |
| `endDate` | Date | Requested availability end; requires `startDate` |
| `condition` | `like_new`, `good`, `fair` | Filter by condition |
| `minPricePaise` | Integer | Minimum daily price |
| `maxPricePaise` | Integer | Maximum daily price |
| `minShareScore` | Number, 0–100 | Minimum lender ShareScore |
| `page` | Positive integer | Result page; defaults to `1` |

Success response:

```json
{ "items": [], "page": 1, "hasMore": false }
```

Each item includes listing data, category and area names, lender public profile
details, photos, and `blocked_dates`.

### `POST /api/items`

Create a listing. Requires a signed-in user with role `lender` or `both`.
The listing API creates listing data; listing photos are uploaded separately by
the web client.

```json
{
  "category_id": "uuid",
  "title": "Cordless drill",
  "description": "Cordless drill with charger",
  "manufactured_on": null,
  "purchase_year": 2022,
  "condition_overall": "good",
  "checklist": { "works_fully": true },
  "price_per_day_paise": 5000,
  "deposit_paise": 20000,
  "pickup_area_id": "uuid",
  "move_out_listing": false,
  "available_from": null
}
```

Send the unused age field as `null`. On success, returns `201` with
`{ "item": <item row> }`.
Invalid fields return `400`; a role that cannot lend returns `403`.

### `GET /api/items/{id}`

Get one active listing. Success response is `{ "item": <listing> }`. The listing
includes lender, area, and category display fields, photos, and blocked date
ranges. An inactive or missing item returns `404`.

### `PATCH /api/items/{id}`

Update a listing owned by the signed-in user. Requires role `lender` or `both`.
At least one valid field is required. Allowed fields:

```json
{
  "title": "Updated title",
  "description": "Updated description",
  "category_id": "uuid",
  "manufactured_on": null,
  "purchase_year": 2022,
  "condition_overall": "good",
  "checklist": { "works_fully": true },
  "price_per_day_paise": 5000,
  "deposit_paise": 20000,
  "pickup_area_id": "uuid",
  "move_out_listing": false,
  "available_from": null,
  "status": "active"
}
```

Only fields being changed need to be sent. `status` may be `active` or `paused`.
Returns `{ "success": true }`; active bookings prevent edits with `409`.

### `DELETE /api/items/{id}`

Mark an owned listing as deleted. Requires a signed-in lender or both-role
owner. Returns `{ "success": true }`; active bookings prevent deletion with
`409`.

## Bookings

### `POST /api/bookings/quote`

Calculate a booking price. Requires a signed-in user.

```json
{ "itemId": "uuid", "startDate": "2026-12-30", "endDate": "2026-12-31" }
```

Returns `paymentMode`, `days`, `startDate`, `endDate`, and a quote containing
`rentalPaise`, `renterFeePaise`, `renterTotalPaise`,
`lenderCommissionPaise`, `lenderEarningsPaise`, `platformRevenuePaise`, and
`depositPaise`. Rejects invalid dates, unavailable items, and booking one's
own item.

### `POST /api/bookings`

Create a booking and start payment. Requires a signed-in borrower or both-role
user. Uses the same JSON input as the quote endpoint.

Success (`201`) includes `bookingId`, `paymentMode`, `orderId`, `amountPaise`,
`currency`, optional `keyId` for Razorpay, and the quote. Role violations return
`403`; unavailable dates return `409`.

### `POST /api/bookings/{id}/decision`

Accept or decline a pending request. Only the booking's lender may decide.

```json
{ "decision": "accept" }
```

`decision` is `accept` or `decline`. Accept returns
`{ "success": true, "status": "confirmed" }`. Decline cancels the booking,
refunds applicable payment/deposit amounts, and returns `status`,
`refundedPaise`, and `depositRefundedPaise`.

### `POST /api/bookings/{id}/cancel`

Cancel a requested or confirmed booking. Only a booking participant may cancel.
Returns `{ "success": true, "feeKeptPaise": 0, "depositRefundedPaise": 0 }`;
an already-cancelled booking reports `alreadyCancelled: true`.

### `POST /api/bookings/{id}/checkout`

Submit a handover condition record. Only the borrower or lender in the booking
may submit, and the booking must be confirmed. Send `multipart/form-data`:

| Field | Type | Required |
| --- | --- | --- |
| `photos` | One or more image files | Yes |
| `checklist` | JSON string | No |
| `notes` | Text | No |

Returns `{ "success": true, "recordId": "uuid", "status": "confirmed" }`.
After both participants submit, status becomes `handed_over`.

### `POST /api/bookings/{id}/return`

Submit return condition photos using the same multipart fields as checkout.
Only booking participants may submit, and the booking must be handed over or
returned.

The lender can instead confirm no damage by sending JSON:

```json
{ "action": "no_damage" }
```

This requires checkout and return photo records, refunds the deposit, and
returns `{ "success": true, "status": "completed" }`. A normal photo submission
returns `{ "success": true, "recordId": "uuid" }`.

### `GET /api/bookings/{id}/condition`

Get signed checkout and return photo URLs for a booking participant:

```json
{ "checkoutPhotos": [], "returnPhotos": [] }
```

Signed URLs expire after one hour.

### `POST /api/bookings/{id}/claim`

Raise a damage claim. Only the lender may submit; checkout and return photos
must exist.

```json
{ "description": "Cracked handle", "claimedAmountPaise": 2500 }
```

The claimed amount must be positive and no greater than the booking deposit.
Returns `{ "success": true, "claimId": "uuid", "status": "disputed" }`.

## Payments

### `POST /api/payments/verify`

Verify a Razorpay payment for the signed-in booking borrower:

```json
{
  "bookingId": "uuid",
  "razorpay_order_id": "order_id",
  "razorpay_payment_id": "payment_id",
  "razorpay_signature": "signature"
}
```

The server checks booking ownership, payment order, and Razorpay signature.
Success returns `{ "success": true, "bookingId": "uuid", "status": "confirmed" }`.

### `POST /api/payments/mock`

Available only when the app is configured for mock payment mode. Requires the
booking borrower.

```json
{ "bookingId": "uuid", "outcome": "success" }
```

`outcome` is `success` or `failure`. A successful response includes
`success: true`, `message`, `amountPaise`, `bookingId`, and `status`. A simulated
failure returns `success: false` and leaves the booking requested. When mock
payments are disabled, the route returns `404`.

### `POST /api/payments/webhook`

Razorpay server-to-server webhook. Send the original JSON body and the
`x-razorpay-signature` header. The signature is verified before processing.
`payment.captured` and `order.paid` events are handled; other valid events
receive `{ "received": true }`.

## Community impact and moving

### `GET /api/impact`

Returns the impact summary: shared transactions, repeat use, potential
purchases avoided, estimated savings, estimated CO₂e, category breakdown, and
assumptions.

Optional query parameters: `areaId`, `categoryId`, `from`, `to`, `userId`, and
`user=me`. `user=me` filters to the signed-in user's borrower activity when a
session is present.

### `GET /api/movers`

Returns move-out listings and the signed-in user's existing listings:

```json
{ "items": [], "existingItems": [] }
```

Optional query parameters: `areaId` and `arrivalDate`.

### `PATCH /api/movers`

Mark an owned item as a move-out listing:

```json
{ "itemId": "uuid", "availableFrom": "2026-12-30" }
```

Requires a signed-in user and only updates a listing owned by that user.
Returns `{ "ok": true }`.

## Ratings

### `POST /api/ratings`

Submit one rating for a completed booking. Only booking participants may rate,
and each participant may submit one rating.

```json
{
  "bookingId": "uuid",
  "stars": 5,
  "comment": "Everything went smoothly",
  "wouldHaveBought": "no"
}
```

`stars` must be an integer from 1 to 5. `wouldHaveBought` is optional and may be
`yes`, `no`, or `not_sure`; only the borrower response is recorded for impact.
Returns `{ "success": true }`.

## Admin claims

### `GET /api/admin/claims`

List open damage claims. Requires an authenticated, non-suspended administrator.
Returns `{ "claims": [] }`.

### `POST /api/admin/claims/{id}`

Review an open claim. Requires an administrator and a reviewer note.

```json
{ "decision": "approve_partial", "amountPaise": 1200, "note": "Repair estimate" }
```

`decision` is `approve_full`, `approve_partial`, or `reject`. Partial approvals
require a positive `amountPaise` no greater than the claim or deposit. Returns
`{ "success": true, "status": "approved_partial", "approvedAmountPaise": 1200 }`.
