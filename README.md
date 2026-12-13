# Pawagold

A polished pet-care website with a real account system using Node.js and Express.

## Run locally

```bash
npm install
npm start
```

Open `http://localhost:3000`.

Accounts are stored locally in `data/accounts.json`. Passwords use salted `scrypt` hashes. Sessions are stored in `data/sessions.json` and expire after seven days.

## Deploy to Render

Use the [Render deployment link](https://render.com/deploy?repo=https://github.com/kerinoh/Pawagold.com). Render reads `render.yaml` to create the Node service and a persistent disk for account and session data. The configured Starter service and persistent disk are paid resources; review Render's current pricing before confirming creation.

GitHub Pages can host only the static homepage; it cannot run account sign-up or sign-in.
