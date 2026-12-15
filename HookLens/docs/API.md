# HookLens HTTP API

Base URL for local development is `http://localhost:5001`. The deployed base URL is the Render service origin. Use UTF-8 JSON for management requests. A success envelope usually has `success: true` and `data`. A 204 response has no body. Management JSON is limited to 12 KiB.

## Access

| Method | Path | Input and outcome |
| --- | --- | --- |
| GET | `/api/health` | Check database access and the endpoints table |
| POST | `/api/auth/register` | `email` and `password`. Creates the user, first endpoint and a 24-hour session. HTTP 201 |
| POST | `/api/auth/login` | Same credentials. Returns a new token and user |
| GET | `/api/auth/me` | Return the current user |
| POST | `/api/auth/logout` | Revoke this session. HTTP 204 |
| DELETE | `/api/auth/account` | Send the current `password`. Delete the account and all its data |

Registration and login return `data.token`. Send it in the `Authorization` header as `Bearer <token>` for all management operations except registration, login and health. Passwords must be 15 to 128 characters. Never send a management token to a webhook URL.

## Endpoint management

| Method | Path | Effect |
| --- | --- | --- |
| GET | `/api/endpoints` | Current user's endpoints, counts and revisions |
| POST | `/api/endpoints` | Send `name` and optional numeric `status`. Returns 201 and the created endpoint |
| PATCH | `/api/endpoints/:id` | Set `name`, numeric `status`, boolean `isActive` or `rotate: true` |
| DELETE | `/api/endpoints/:id` | Remove this endpoint and its history |
| GET | `/api/endpoints/:id/requests` | Newest summaries first. Optional `page` and `limit` from 1 to 100. Default page 1 and limit 100 |
| GET | `/api/endpoints/:id/requests/:requestId` | Fetch headers, query, body and metadata |
| DELETE | `/api/endpoints/:id/requests/:requestId` | Remove one request |
| DELETE | `/api/endpoints/:id/requests` | Clear the endpoint history |

Endpoint names must be unique per owner and contain 1 to 60 characters. The public slug is different from the private endpoint ID. Rotation changes only the public slug. The list returns an array and the request history includes a count of returned rows. Offset pages can shift while new events arrive.

## Incoming test deliveries

Use `/h/:slug` with GET, POST, PUT, PATCH, DELETE or HEAD. OPTIONS handles browser preflight without writing an event. The receiver accepts at most 65,536 bytes of uncompressed content. An inactive or unknown slug returns 404.

~~~json
{
  "event": "order.paid",
  "order_id": "example-401",
  "amount": 1200,
  "currency": "INR"
}
~~~

Send that object with `Content-Type: application/json`. A typical default response is shown below with an illustrative receipt ID.

~~~json
{
  "captured": true,
  "id": "d9535f83-50d2-4686-8a33-ba932c65eb2d",
  "status": 200
}
~~~

The configured status can be 200, 201, 202, 204, 400, 409, 422, 429 or 500. Every successful capture sets `X-HookLens-Id`. A simulated error status therefore remains distinguishable from a failed write. HEAD and 204 return no response body.

| Body kind | Saved representation |
| --- | --- |
| JSON and application/*+json | Parsed JSON with common sensitive keys masked |
| URL-encoded form | Field map with arrays for repeated keys |
| Empty | Null plus metadata |
| Malformed JSON | Null with `invalid-json` marker |
| Other format | Null with `omitted` marker |

JSON-shaped objects or arrays with a missing or plain-text content type are parsed when possible. JavaScript numbers can lose precision for large integer IDs. Send large IDs as strings. Only selected diagnostic headers are stored, with credential-like keys masked. Field-name matching is best effort. Do not send sensitive values.

## Error handling

A failed management call returns `success: false`, a safe message and a request ID. Every response has an `X-Request-Id` header. That ID identifies one HTTP exchange. A capture ID identifies a saved record.

| Code | Interpretation |
| --- | --- |
| 400 | Invalid management input or malformed request |
| 401 | Missing or expired session, or rejected credentials |
| 404 | Resource unavailable or inaccessible to this account |
| 409 | Duplicate email, conflicting endpoint name or endpoint quota |
| 413 / 415 | Oversized content or unsupported encoding |
| 422 | Structured input nested beyond the supported depth |
| 429 | A real throttle includes Retry-After. A simulated 429 has a capture receipt |
| 500 / 503 | Unexpected failure or temporary unavailability. Check receipt and history before retrying |

By default one IP can make 150 deliveries or 300 management calls per minute per process. Registration allows six attempts, login fifteen and account deletion eight in a minute. The process also limits concurrent password derivations. These limits restart with the process.
