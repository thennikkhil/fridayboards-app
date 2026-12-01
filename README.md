# FridayBoards

FridayBoards is a collaborative whiteboard for student study groups. Open a shared board to sketch a diagram, annotate a PDF, or write notes together. Each person can see the group's cursors and edits as they happen.

## Local setup

1. Install Node.js 22 and npm. From the repository root, run `npm ci`.
2. Copy the environment template with `cp .env.example .env.local`.
3. Set `MONGODB_URI` to a MongoDB connection string with a database name, such as `mongodb://127.0.0.1:27017/fridayboards`. Set `BETTER_AUTH_URL` to `http://localhost:3000` and generate a private `BETTER_AUTH_SECRET` with `openssl rand -hex 32`.
4. Set `RESEND_API_KEY` and `EMAIL_FROM` to send signup confirmation and password reset emails. Use a sender address on a domain verified in Resend.
5. Set `LIVEBLOCKS_SECRET_KEY` to your Liveblocks project's secret key. The shared canvas and notes use Liveblocks rooms.
6. Run `npm run dev` and open [localhost:3000](http://localhost:3000). Create an account, confirm your email, then create a board from the dashboard. Use **Share** to invite another account and try editing the same board together.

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

Run `npm run format` to format changes. CI runs the following checks:

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

Start new commit subjects with `feat:` for features, `fix:` for bug fixes, or `chore:` for maintenance.
