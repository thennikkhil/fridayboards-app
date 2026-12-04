# fridayboards

fridayboards is a collaborative whiteboard for student study groups. Open a shared board to sketch a diagram, annotate a PDF, or write notes together. Each person can see the group's cursors and edits as they happen.

## Local setup

1. Install Node.js 22 and npm. From the repository root, run `npm ci`.
2. If you don’t have a local environment file, copy the template with `cp .env.example .env.local` on macOS or Linux, or `Copy-Item .env.example .env.local` in Windows PowerShell.
3. Set `MONGODB_URI` to a MongoDB connection string with a database name, such as `mongodb://127.0.0.1:27017/fridayboards`. Set `BETTER_AUTH_URL` to `http://localhost:3000` and generate a private `BETTER_AUTH_SECRET` with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.
4. Set `RESEND_API_KEY` and `EMAIL_FROM` to send signup confirmation and password reset emails. Use a sender address on a domain verified in Resend.
5. Set `LIVEBLOCKS_SECRET_KEY` to your Liveblocks project's secret key. The shared canvas and notes use Liveblocks rooms.
6. Run `npm run dev` and open [localhost:3000](http://localhost:3000). Create an account, confirm your email, then create a board from the dashboard. Use **Share** to invite another account and try editing the same board together.

### Rehearse the local fallback

Run `npm run build` and `npm run start` on port 3000 with your local environment settings. Use a working MongoDB instance and a Liveblocks key for your development project. Sign in with a verified demo account and reopen its prepared board. If the demo uses an uploaded PDF or a call, test those features with the settings below. This local fallback still needs internet for hosted services. Keep a screen recording for a fully offline demo.

### Optional widgets and services

| Feature               | Configuration                                                                                                                                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF and image uploads | Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`. Give the credentials read/write access to the bucket and configure bucket CORS for the app origin, including browser GET and PUT requests and the Content-Type header. |
| Video calls           | Set `LIVEKIT_URL` to the project's WebSocket URL and provide `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`. Two board members can open the Video call widget to test the room.                                                                              |
| YouTube search        | Enable the YouTube Data API v3 and set `YOUTUBE_API_KEY`. Pasting a video link works without a search key.                                                                                                                                               |

Keep service credentials server-side. Set the same variables in your deployment environment and update `BETTER_AUTH_URL` to its public origin.

## Inside a board

Use the left toolbar to add a **Notes** widget. Each widget has its own shared document. Type `/` for headings, lists, checkboxes, quotes, code blocks, or a divider.

The **Video call** widget supports up to eight participants. Camera and microphone access begins when you join, and an empty room closes after five minutes.

## Working on the app

`app/` contains Next.js routes and server actions. The canvas tools live in `components/whiteboard/`, and the collaborative widgets live in `components/widgets/`. MongoDB document types and schemas live in `lib/models/`.

### Follow a board session

| File                                                     | What goes in and what comes out                                                                                    | Why it lives here                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| [Authentication](lib/auth.ts)                            | An email and password can produce a session, a verification email, or a lockout response.                          | Every client goes through the same password checks and account-level attempt limit.                                |
| [Board access](lib/db/access.ts)                         | A user ID and board ID resolve to permission or an access error.                                                   | Workspace members and direct board invitees can use the same board without gaining the same workspace permissions. |
| [Server actions](app/actions.ts)                         | Form inputs and a server session drive changes to boards, spaces, favorites, and invites.                          | Each mutation checks who can make the change before writing to MongoDB.                                            |
| [Canvas authorization](app/api/liveblocks-auth/route.ts) | A signed-in request names a room and receives a Liveblocks authorization response.                                 | Checking the board ID before granting room access keeps collaboration scoped to that board.                        |
| [Whiteboard](components/whiteboard.tsx)                  | Board metadata, shared layers, and participant presence become a canvas. Editing sends mutations back to the room. | Everyone shares the content while each person keeps their own camera and active tool.                              |
| [Dashboard](components/dashboard.tsx)                    | Workspace and board summaries become searchable cards and actions such as opening, renaming, and restoring boards. | Local search and menu state keep browsing responsive. Server actions check permissions again when saving.          |

### Follow a widget interaction

| Widget                                             | Input, output, and design choice                                                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Counter](components/widgets/counter.tsx)          | A button press applies this person's step size to the shared count. Others see the count change while keeping their own step size.                                   |
| [Timer](components/widgets/board-timer.tsx)        | Start, pause, or reset updates a shared timestamp and elapsed time. Each browser computes the display locally, so ticking does not write to the board.               |
| [Notes](components/widgets/notes/notes-widget.tsx) | Typing and formatting commands edit a Tiptap document. The widget ID selects its Liveblocks field so two notes on the same board stay separate.                      |
| [YouTube](components/widgets/youtube.tsx)          | A link or search result selects a video and updates shared playback data. Search input and results stay local until someone picks a video.                           |
| [PDF](components/widgets/pdf/pdf-widget.tsx)       | A stored file ID opens a document in the viewer. The viewer loads the uploaded bytes or a signed URL and adjusts for board zoom so selection lines up with the page. |
| [Video call](components/widgets/call/index.tsx)    | Joining sends the board and widget IDs for a LiveKit ticket. Everyone in the same widget joins the same room, and leaving disconnects that person.                   |

Use kebab-case for source filenames, PascalCase for React components, and the `use` prefix for hooks. Use US spelling. Keep comments to a single line when a decision needs explaining. API errors use tagged logs and JSON responses. Show failed actions with a toast and keep field-specific feedback next to its input.

Run `npm run format` to format changes. CI runs the following checks:

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

Start new commit subjects with `feat:` for features, `fix:` for bug fixes, or `chore:` for maintenance.
