# Relay

Relay is a request and approval app. Creators prepare requests and track their progress. Reviewers approve or reject submitted work. Every workflow change adds an entry to the request timeline. Optional Gemini Decision 2 checks help creators fill gaps and reviewers spot time-sensitive requests.

## Hosted demo

[Open Relay on Vercel](https://relay-request-approval.vercel.app). Try both roles in the same browser using sample data. Each browser gets a separate 24-hour workspace. Choose **Check draft** to get a live Gemini Decision 2 suggestion, then submit the request and switch to Reviewer to see the result. Only a reviewer can approve or reject it.

On Vercel, each API call restores an in-memory SQLite database from the seed data and an encrypted, HTTP-only cookie containing the changes and demo session. This keeps visitors separate. Clearing cookies resets the demo. Storage is limited to a small set of changes, and simultaneous writes from multiple tabs can overwrite each other. For shared use, replace this demo storage with a durable database and authenticated accounts.

To deploy your own demo, select Node.js 24 and set the server-only environment variable `RELAY_DEMO_SECRET` to a random 32-byte hex string. Generate one with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. For live checks, add `GEMINI_API_KEY` as a production secret and redeploy. Never prefix either variable with `NEXT_PUBLIC_`.

The hosted app keeps the 24 most recent checks in a separate encrypted cookie. Each server instance limits uncached checks to 15 per IP address per minute. Public visitors share the project's Google API quota. This per-instance limit cannot enforce a global spending cap. Configure provider quotas before sharing a deployment that uses paid API access.

![Relay creator dashboard with request totals, category filters and status history](docs/dashboard.png)

[View the dark theme](docs/dark.png)

## Run locally

Use Node.js 24 LTS and npm. The server uses Node’s built-in SQLite module. No database service, account or API key is required.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The first visit creates `.data/relay.sqlite` and seeds 24 sample requests. Changes survive restarts. To start fresh, stop the server and move the database file to a backup location before restarting.

## Try the workflow

1. As **Alex Morgan (Creator)**, select **New request**. Enter “Figma editor access” and “I need edit permissions on the design system project.”
2. Select **Access** or apply Gemini’s suggestion. Add a reason and run **Check draft** if configured. Save the draft.
3. Open the draft to see its timeline. Switch to **Reviewer** and verify the draft is private. Switch back to **Creator**, open the draft, and choose **Submit**.
4. As **Maya Patel (Reviewer)**, filter by **Submitted** and **Access**. Open the request, approve it, and confirm.
5. Return to **Creator** and search for the request ID. The timeline shows who submitted and approved it. Cancellation is no longer available.

Use the moon or sun button to switch themes. Press `/` to focus search and `Esc` to close a panel. The activity log combines events from all visible requests. The dashboard cards show current totals. Their small charts show 15 daily samples of recent activity, with older events weighted less heavily.

## Architecture

```mermaid
flowchart TD
    UI["Next.js App Router · React · Tailwind CSS · shadcn/ui · Lucide"]
    API["Route handlers · session lookup · Zod validation"]
    Store["Request store · SQLite transaction"]
    Rules["Workflow rules · ownership · allowed transitions"]
    DB[("Local SQLite · requests, history and sessions")]
    Advice["Request checks · server only"]
    Gemini["Google Decisions API · Gemini Decision 2"]
    UI -->|JSON| API
    API -->|list, read or change| Store
    Store -->|authorize and validate| Rules
    Rules -->|validated request| Store
    Store --> DB
    API -->|explicit check| Advice
    Advice -->|title and description| Gemini
    Gemini -->|typed answers| Advice
    Advice <-->|cache by creator and content| DB
    Advice -->|validated suggestions| UI
```

- [Route handlers](app/api) translate HTTP requests to domain operations. [Shared schemas](lib/model.ts) reject unknown fields, including attempts to supply a role, owner or status.
- [Workflow rules](lib/workflow.ts) check identity, ownership and state independently of the UI. Each change requires the current history length as its version.
- [SQLite storage](lib/store.ts) reads, validates and writes within a single immediate transaction. A stale action returns HTTP 409. Request data and the event list are stored together so the timeline always reflects the saved status.
- [UI components](components) handle search, filters, sorting, pagination and confirmations. The app refreshes when the tab becomes visible and once per minute. Client-side filtering and a single local database are appropriate for the small demo dataset.

## Workflow and assumptions

| Current state | Actor | Allowed actions |
| --- | --- | --- |
| Draft | Owning creator | Edit, submit or cancel |
| Submitted | Owning creator | Cancel |
| Submitted | Reviewer | Approve or reject |
| Approved, Rejected, Cancelled | Everyone | Read only |

The brief allows cancellation before approval. Relay interprets rejection as a completed decision and only allows cancellation from Draft or Submitted. Reviewers can see requests that have been submitted at least once. They cannot see private drafts or drafts cancelled before submission. Direct submission saves a draft first and then submits it. If submission fails, the draft remains available.

**Demo identity.** The role switcher signs into one of two predefined accounts without a password. The server maps a random HTTP-only session cookie to a user and derives their role. Anyone running the demo can choose either account. A production application handling real data would require authenticated identities and shared rate limits.

## Gemini Decision 2

Get an API key from [Google AI Studio](https://aistudio.google.com/apikey). If you don’t have a local configuration yet, copy `.env.example` to `.env.local`. Replace the placeholder in this line, save and restart the server.

```dotenv
GEMINI_API_KEY=PASTE_YOUR_GOOGLE_AI_STUDIO_KEY_HERE
```

Keep the key in the Git-ignored local file. Only the server reads it. [Google’s pricing page](https://aistudio.google.com/docs/pricing#gemini-decision-2) lists a free tier and indicates that free-tier inputs may be used for product improvement. Check your project’s tier and limits in AI Studio. Use fictional data for the demo.

### Try a check

Enter “Staging dashboard access” with the description “Please grant read-only access to the staging dashboard. The release is blocked until we verify the charts before tomorrow morning.” Run **Check draft** to see if Gemini detects the deadline and suggests **Access**.

- **Draft readiness** checks the creator’s drafts. Select **Needs detail** to see drafts where the action or purpose could be clearer. **Open draft** prioritizes these items.
- **Review priorities** checks submitted requests. **Review next** prioritizes time-sensitive items. The oldest checked request wins a tie. Use the filters to narrow the group. A request can be both time-sensitive and missing detail.
- **Request details** show the same check to both roles after submission. Suggestions do not grant permissions, change status, or block a decision.

The dashboard confirms up to five filtered requests at a time and checks them sequentially. Each uncached check sends only the request title and description as user data. Normal saves and submissions make no model calls. SQLite stores the validated answers under a hash of creator ID, model, question version, title and description. Editing the text invalidates the match. Changing the category or submitting unchanged text reuses the result.

[The server integration](lib/gemini.ts) sends four questions in one [Decisions API call](https://aistudio.google.com/docs/decisions-api) per uncached item. A choice question suggests a category at confidence ≥ 0.70. Three yes/no questions check scope, purpose and time pressure. Scope and purpose each require probability ≥ 0.70. Urgency requires ≥ 0.80. These thresholds are demo heuristics. The UI renders fixed descriptions from validated fields. Quota errors, missing credentials and malformed responses leave manual review available.

## HTTP API

Send JSON and retain the session cookie. Call `POST /api/session` first. The browser does this automatically.

| Method and path | Input or result |
| --- | --- |
| `POST /api/session` | `{}` resumes or starts a session. `{"id":"maya"}` or `{"id":"alex"}` selects a demo account. |
| `GET /api/requests` | Lists visible requests, newest update first. |
| `GET /api/requests/:id` | Returns one visible request including history. |
| `POST /api/requests` | Creates a draft with title, description and optional category. Returns 201. |
| `PATCH /api/requests/:id` | Send `{"action":"submit","version":1}`. Other actions are approve, reject, cancel and edit. For edit, include the full draft fields. |
| `POST /api/check` | Creators can send title and description. For saved requests, send id and version. The server checks visibility and active status first. |

Errors include a machine-readable code and message. Schema failures also include field issues. The API uses 400 for malformed JSON, 401 for missing sessions, 403 for forbidden actions, 404 for unknown requests, 409 for conflicts, 415 for unsupported content types and 422 for invalid fields. The optional check returns 429 for quota limits, 502 for provider failures or 503 when disabled.

```json
{"error":{"code":"INVALID_TRANSITION","message":"Cannot approve a request in Rejected status."}}
```

## Verification

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm start
```

[Workflow tests](tests/workflow.test.ts) cover all 40 role, state and action combinations, ownership, draft edits, stale writes, input validation and simulated Gemini responses. [Route tests](tests/api.test.ts) call the actual handlers with an isolated SQLite database and a test cookie jar. They verify privacy, cache reuse, invalidation, quota handling and workflow isolation. Tests require no credentials and spend no API credits.
