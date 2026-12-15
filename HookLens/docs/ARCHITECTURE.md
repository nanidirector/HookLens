# How one webhook becomes an inspectable delivery

A webhook provider is an HTTP client. It only needs the generated receiver URL. A developer is a separate client who signs in to manage endpoints and read data.

~~~mermaid
sequenceDiagram
    participant S as Sender
    participant E as Express
    participant M as MySQL
    participant R as React
    S->>E: POST /h/:slug
    E->>E: Limit bytes, parse, redact
    E->>M: Begin and lock active endpoint
    E->>M: Save delivery, trim history, increment revision
    M-->>E: Commit
    E-->>S: Configured status and receipt
    R->>E: Authenticated endpoint list
    E->>M: Read endpoints owned by session
    E-->>R: Counts and revisions
    R->>E: Request changed history and selected detail
    E->>M: Match owner, endpoint and request
    E-->>R: Redacted fields and metadata
~~~

## Storage and ownership

~~~mermaid
erDiagram
    USERS ||--o{ SESSIONS : opens
    USERS ||--o{ ENDPOINTS : owns
    ENDPOINTS ||--o{ WEBHOOK_REQUESTS : receives
~~~

- Account creation inserts one user, one starter endpoint and a session in one transaction. Passwords use Node scrypt with a random salt. A random bearer token is returned once. Only its digest is stored.
- The management API derives user identity from the active session. It never accepts a user ID to decide ownership. Owner-scoped queries return 404 for other users' resources.
- New endpoint creation locks the user row before counting endpoints. An owner and name unique key enforces uniqueness even when creates overlap.
- A public UUID slug grants write access only. The management ID stays stable through rotations. Endpoint deletion cascades to the request table.
- A monotonically increasing internal sequence gives deterministic newest-first ordering. An indexed lookup locates the 101st row and prunes that row and older ones. The endpoint lock serializes pruning for one receiver. Very busy receivers can become lock bottlenecks.
- The seven-day read predicate is independent of batch cleanup. Rows are filtered even when the cleanup timer is not running.

## Frontend

The static build uses browser modules and copies the two production React distributions from the lockfile installation. A local playground and a live API adapter expose similar operations. A visible tab polls the endpoint summary every six seconds. The selected endpoint's revision and total determine whether to reload history. An increasing generation counter rejects stale poll results. Details are fetched separately. The JSON comparator escapes path segments and caps output at 200 changes.

## Deliberate boundaries

This is a debugging tool for synthetic data. It cannot prove who sent a delivery. It does not verify original payload signatures, forward traffic to arbitrary URLs, guarantee exactly-once processing or retain an immutable audit archive. Repeated deliveries are useful debugging evidence and get separate IDs. Retesting reconstructs JSON from the redacted data. Normalization can change formatting and key order.

The server keeps session digests in MySQL. The client keeps its bearer token in session storage, so scripts running in the site origin could access it. Keep the origin dedicated, avoid untrusted scripts and review the deployed content security policy. CORS controls browser response access. Private API authorization always runs on the server.

## Validation

Run `npm test` for validation, masking, diff and playground tests. Run `npm run test:mysql` on an isolated MySQL test database to exercise actual HTTP routes, database transactions, session revocation, retention and cross-account denial. The concurrency test issues 105 requests in groups of seven and asserts the physical and visible row counts. It checks the retention rule, not a throughput target.
