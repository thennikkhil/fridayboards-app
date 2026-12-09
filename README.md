# FridayBoards

FridayBoards is a shared whiteboard for study groups. I built it to see how a group could work through a problem together with a canvas, shared notes, and reference material in one place. It’s a personal development project that I work on when time allows. The core workflow is in place, and the limitations below explain where it’s still rough.

## What you can try

- Create a study space, make a board, and invite someone to the space or to a single board.
- Draw freehand, add shapes, text, sticky notes, and images, and see other participants’ cursors as they work.
- Add collaborative rich-text notes, a shared timer or counter, and an embedded YouTube video.
- Upload a PDF, mark it up in the browser, and download an annotated copy.
- Start a voice or video call from a board. A call supports up to eight participants.

File uploads, calls, and YouTube keyword search need their respective service credentials. YouTube links can be pasted without a search key.

## How it works

| Part                      | Technology and responsibility                                                                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App                       | Next.js App Router, React, TypeScript, Tailwind CSS, and custom CSS. One app serves the pages, server actions, and API routes.                                                                                   |
| Accounts and board access | Better Auth handles email/password sign-in and sessions. Resend delivers verification and reset emails. MongoDB stores accounts, spaces, memberships, board metadata, and file records. App models use Mongoose. |
| Realtime canvas           | Liveblocks stores canvas layers and widget state, and broadcasts cursors and selections. Each person controls their own zoom and viewport. Notes use a separate shared Tiptap document per widget.               |
| Files and media           | Cloudflare R2 stores PDFs and images. EmbedPDF renders and annotates PDFs in the browser. LiveKit handles calls. The YouTube Data API supplies keyword search.                                                   |

### Opening a shared board

The board page checks the session and board access in MongoDB. The Liveblocks authorization endpoint repeats the board access check before minting a credential scoped to that room. The browser then connects to Liveblocks to read and update the canvas. A direct board invite grants access to that board only. [Board page](app/board/%5BboardId%5D/page.tsx) · [Access rules](lib/db/access.ts) · [Room authorization](app/api/liveblocks-auth/route.ts)

### Uploading a file

The upload route checks board access and returns a short-lived R2 upload URL. The browser sends the bytes directly to the bucket. A confirmation route checks the stored file’s size and header before marking it ready. Board layers reference a file ID, which members exchange for a fresh download URL when needed. [Upload routes](app/api/files) · [R2 client](lib/r2.ts)

## What’s unfinished

- **PDF collaboration.** The uploaded PDF is shared. Annotations are local to the open viewer. Download the marked copy to keep your changes. Saving annotations back to the board and syncing them between users are still missing.
- **Scheduled cleanup.** Expired boards and spaces are purged in batches when someone loads the dashboard. A scheduled job that runs without dashboard traffic is still missing.
- **Offline use.** The board depends on Liveblocks for collaboration. A full offline editing and sync workflow is still missing.
- **Browser and load testing.** CI covers automated tests and a Windows landing-page smoke check. A multi-user browser suite spanning account setup, invites, shared editing, uploads, and calls is still missing. Large boards and concurrent sessions also need load testing.

## Run locally

Use Node.js 22 and npm, a MongoDB database, a Liveblocks project, and a Resend sender on a verified domain.

```sh
npm ci
(umask 077 && cp .env.example .env.local)
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

On Windows PowerShell, use `Copy-Item .env.example .env.local` for the copy step. If you already have a local env file, add any missing settings to it.

Fill in the required section of [.env.example](.env.example) in your local env file. Use a MongoDB URI that includes a database name, paste the generated value into `BETTER_AUTH_SECRET`, and add your Liveblocks and Resend settings. Leave `BETTER_AUTH_URL` at `http://localhost:3000` for local use.

| Optional feature       | Configuration                                                                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Images and PDFs        | Fill in the `R2_*` variables. Use bucket-scoped credentials with read/write access and allow browser `GET` and `PUT` requests and the `Content-Type` header for your app origin in the bucket’s CORS settings. |
| Voice and video calls  | Set `LIVEKIT_URL` to your LiveKit project’s `wss://` origin and fill in `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`.                                                                                            |
| YouTube keyword search | Enable the YouTube Data API v3 and set `YOUTUBE_API_KEY`.                                                                                                                                                      |

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000), create an account, confirm your email, and make a board. To try collaboration, open a second browser profile and accept a board invite with a second account.

Keep credentials in your ignored local env file or your hosting provider’s environment settings. Set `BETTER_AUTH_URL` to the deployed origin if you deploy the app. If a credential has been shared or committed, revoke it with the provider and replace it where it’s used.

## Repository layout

| Path                                                                                                       | What lives there                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [app/](app)                                                                                                | Pages, server actions for boards and spaces, and route handlers for auth, room credentials, uploads, and search. |
| [components/whiteboard.tsx](components/whiteboard.tsx) and [components/whiteboard/](components/whiteboard) | Canvas rendering, tools, pointer input, camera, and layer editing.                                               |
| [components/widgets/](components/widgets)                                                                  | Widget registry and the notes, timer, counter, PDF, YouTube, and call implementations.                           |
| [lib/](lib)                                                                                                | Database models and access checks, service clients, and shared canvas logic.                                     |
| [tests/](tests)                                                                                            | Vitest tests for access, account flows, canvas tools, uploads, and widgets.                                      |
| [.github/workflows/ci.yml](.github/workflows/ci.yml)                                                       | Checks that run on Ubuntu and Windows.                                                                           |

## Checks

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

Built by [Nikhil Kumar](https://github.com/thennikkhil).
