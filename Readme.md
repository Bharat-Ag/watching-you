# CodeShare

A no-login code-sharing app with a Next.js client and an Express + MongoDB Atlas API.

## Project layout

- `client/` — Next.js App Router UI.
- `server/` — Express API, MongoDB connection, and share model.

## Run locally

1. Install Node.js 20.9 or later. Run `npm install` separately inside `server/` and `client/`.
2. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` to your MongoDB Atlas connection string. In Atlas, allow network access from the machine or deployment running the API.
3. Copy `client/.env.example` to `client/.env.local`. Set `NEXT_PUBLIC_API_URL` to the Express API URL if it differs from `http://localhost:4000`.
4. In one terminal, run `cd server && npm run dev`; in another, run `cd client && npm run dev`.
5. Open `http://localhost:3000`.

The server allows requests from `http://localhost:3000` by default. Set `CLIENT_ORIGIN` in the server environment to the deployed client origin(s), comma-separated if needed. Set `PORT` to change the API port.

## How sharing works

- Write a snippet and choose its language, then select **Share code** to create a public link.
- The app stays in dark mode; choose a code text color before sharing (Dark is the default), and that choice is shown to visitors.
- The first successful open does not need a key. Each later open requires the current key.
- The current key is shown when a share is created and can be retrieved later from the private manager link. Keep that link secret.
- Keys rotate when requested after 45 minutes. A visitor's view locks when its tab is hidden or after five minutes without keyboard, pointer, or touch activity; unlocking requires the current key.
- MongoDB records each successful open in `share_count` and the current key's issue time in `time_shared`.

The app does not include accounts, live co-editing, or automatic share expiration. Access keys are a sharing gate, not encryption: anyone who has the public link and current key can view the snippet.
