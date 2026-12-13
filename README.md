# Pawagold

A polished pet-care website with a real account system using Node.js and Express.

## Run locally

```bash
npm install
npm start
```

Open `http://localhost:3000`.

Accounts are stored locally in `data/accounts.json`. Passwords use salted `scrypt` hashes. Sessions are stored in `data/sessions.json` and expire after seven days.

## Deploy

Set `PORT` if your host requires it. Deploy the repository to a Node-compatible host such as Render, Railway, or Fly.io. GitHub Pages can host only the static homepage; it cannot run account sign-up or sign-in.
