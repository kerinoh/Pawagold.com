const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const ACCOUNT_FILE = path.join(DATA_DIR, "accounts.json");
const SESSION_FILE = path.join(DATA_DIR, "sessions.json");
const COOKIE_NAME = "pawagold_session";

fs.mkdirSync(DATA_DIR, { recursive: true });

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2));
  fs.renameSync(temp, file);
}

let accounts = readJson(ACCOUNT_FILE, {});
let sessions = readJson(SESSION_FILE, {});

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, account) {
  return crypto.timingSafeEqual(
    crypto.scryptSync(password, account.salt, 64),
    Buffer.from(account.passwordHash, "hex")
  );
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").filter(Boolean).map((part) => {
    const index = part.indexOf("=");
    return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1))];
  }));
}

function getSession(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  const session = token ? sessions[token] : null;
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    delete sessions[token];
    writeJson(SESSION_FILE, sessions);
    return null;
  }
  return session;
}

function requireAuth(req, res, next) {
  const session = getSession(req);
  if (!session || !accounts[session.accountId]) {
    return res.redirect("/login");
  }
  req.account = accounts[session.accountId];
  req.accountId = session.accountId;
  next();
}

function setSession(res, accountId) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions[token] = { accountId, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 };
  writeJson(SESSION_FILE, sessions);
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`);
}

function authPage({ title, mode, error = "" }) {
  const isSignup = mode === "signup";
  return `<!doctype html>
  <html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} | Pawagold</title><link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css"></head><body>
  <main class="auth-page">
    <section class="auth-side"><div class="auth-art"><a class="brand" href="/"><span class="brand-mark">🐾</span><span>Pawagold</span></a><div class="auth-pet">🐕</div><blockquote>“The little moments are where the best memories begin.”</blockquote></div></section>
    <section class="auth-main"><form class="auth-card" method="post" action="/${mode}">
      <span class="kicker">Pawagold account</span><h1>${isSignup ? "Join the pack" : "Welcome back"}</h1>
      <p>${isSignup ? "Create your free account and meet your pet’s next chapter." : "Sign in to keep every golden moment in reach."}</p>
      ${error ? `<div class="error" role="alert">${escapeHtml(error)}</div>` : ""}
      ${isSignup ? `<label class="field"><span>Name</span><input name="name" autocomplete="name" required maxlength="80"></label>` : ""}
      <label class="field"><span>Email address</span><input type="email" name="email" autocomplete="email" required maxlength="254"></label>
      <label class="field"><span>Password</span><input type="password" name="password" autocomplete="${isSignup ? "new-password" : "current-password"}" required minlength="8"></label>
      <button class="button" type="submit">${isSignup ? "Create account" : "Sign in"} <span>→</span></button>
      <div class="auth-switch">${isSignup ? "Already a member?" : "New to Pawagold?"} <a href="/${isSignup ? "login" : "signup"}">${isSignup ? "Sign in" : "Create an account"}</a></div>
    </form></section>
  </main></body></html>`;
}

app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.get("/signup", (req, res) => res.send(authPage({ title: "Create account", mode: "signup" })));
app.post("/signup", (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (name.length < 2) return res.status(400).send(authPage({ title: "Create account", mode: "signup", error: "Please enter your name." }));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).send(authPage({ title: "Create account", mode: "signup", error: "Please enter a valid email address." }));
  if (password.length < 8) return res.status(400).send(authPage({ title: "Create account", mode: "signup", error: "Password must be at least 8 characters." }));
  if (Object.values(accounts).some((account) => account.email === email)) return res.status(409).send(authPage({ title: "Create account", mode: "signup", error: "An account with this email already exists." }));

  const accountId = crypto.randomUUID();
  const passwordRecord = hashPassword(password);
  accounts[accountId] = {
    id: accountId,
    name,
    email,
    passwordHash: passwordRecord.hash,
    salt: passwordRecord.salt,
    createdAt: new Date().toISOString()
  };
  writeJson(ACCOUNT_FILE, accounts);
  setSession(res, accountId);
  res.redirect("/dashboard");
});

app.get("/login", (req, res) => {
  if (getSession(req)) return res.redirect("/dashboard");
  res.send(authPage({ title: "Sign in", mode: "login" }));
});
app.post("/login", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const accountEntry = Object.entries(accounts).find(([, account]) => account.email === email);
  if (!accountEntry) return res.status(401).send(authPage({ title: "Sign in", mode: "login", error: "Email or password is incorrect." }));
  try {
    if (!verifyPassword(password, accountEntry[1])) throw new Error("Invalid password");
  } catch {
    return res.status(401).send(authPage({ title: "Sign in", mode: "login", error: "Email or password is incorrect." }));
  }
  setSession(res, accountEntry[0]);
  res.redirect("/dashboard");
});

app.post("/logout", (req, res) => {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token) {
    delete sessions[token];
    writeJson(SESSION_FILE, sessions);
  }
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  res.redirect("/");
});

app.get("/dashboard", requireAuth, (req, res) => {
  const firstName = req.account.name.split(/\s+/)[0];
  res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Your Pawagold</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css"></head><body><div class="dashboard">
  <nav class="dash-nav"><a class="brand" href="/"><span class="brand-mark">🐾</span><span>Pawagold</span></a><form method="post" action="/logout"><button type="submit">Sign out</button></form></nav>
  <main class="dash-main"><div class="dash-welcome"><div><span class="kicker">Member dashboard</span><h1>Good morning, ${escapeHtml(firstName)}</h1></div></div>
  <div class="dash-grid"><section class="dash-card"><h2>Your pet</h2><div class="pet-row"><div class="pet-avatar">🐕</div><div><small>COMPANION PROFILE</small><strong>Ready to personalize</strong></div></div></section>
  <section class="dash-card score-card"><h2>Gold paws</h2><strong>250</strong><p>Welcome reward earned</p></section></div></main></div></body></html>`);
});

app.use((req, res) => res.status(404).send("Not found"));

if (require.main === module) {
  app.listen(PORT, "0.0.0.0", () => console.log(`Pawagold is running at http://localhost:${PORT}`));
}

module.exports = app;
