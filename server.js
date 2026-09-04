// server.js
//
// Serves the Gradeway frontend (public/) and one API route:
// POST /api/sync — logs into HAC (or reuses a cached session), fetches
// and parses grades, returns them in Gradeway's classes shape.
//
// Session handling: rather than logging into HAC on every sync (slow,
// and needlessly hammers their login endpoint), we cache the actual
// HacSession object in memory, keyed by a random token we hand the
// browser as a cookie. As long as that cached session still works
// against HAC, syncing needs no credentials at all. Only once HAC
// actually rejects the cached session do we ask the browser to
// re-submit a username/password.
//
// This trades the earlier fully-stateless design for a small amount
// of server memory — acceptable at this project's scale (see the
// planning conversation this was built from).

const express = require("express");
const crypto = require("crypto");
const { HacSession, BASE_URL } = require("./hac-client");
const { parseClasswork } = require("./services/parseClasswork");
const { mapToGradeway } = require("./services/mapToGradeway");

const app = express();
app.set("trust proxy", 1); // needed so req.secure is accurate behind Render's proxy
app.use(express.json());
app.use(express.static("public"));

// token -> { session: HacSession, expiresAt: number }
// In-memory only — resets if the server restarts. That's fine: it
// just means everyone re-authenticates once, same as a cold cache.
const sessionStore = new Map();
const SESSION_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours, adjust once we know HAC's real timeout

function generateToken() {
  return crypto.randomBytes(24).toString("hex");
}

function getTokenFromRequest(req) {
  const cookieHeader = req.headers.cookie || "";
  const match = cookieHeader.match(/gradewaySession=([a-f0-9]+)/);
  return match ? match[1] : null;
}

// Fetches the Classwork parent page + the legacy iframe page that
// actually contains the grade tables. Returns { expired, html }.
async function fetchClassworkHtml(session) {
  const parentRes = await session.fetch("/Classes/Classwork");
  if (parentRes.url.toLowerCase().includes("logon")) {
    return { expired: true, html: null };
  }

  const assignRes = await session.fetch("/Content/Student/Assignments.aspx", {
    headers: { Referer: `${BASE_URL}/Classes/Classwork` },
  });
  if (assignRes.url.toLowerCase().includes("logon")) {
    return { expired: true, html: null };
  }

  return { expired: false, html: await assignRes.text() };
}

app.post("/api/sync", async (req, res) => {
  try {
    const existingToken = getTokenFromRequest(req);
    const cached = existingToken ? sessionStore.get(existingToken) : null;

    let session;
    let token = existingToken;
    let usedCache = false;

    if (cached && Date.now() < cached.expiresAt) {
      session = cached.session;
      usedCache = true;
    } else {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(401).json({
          error: "auth_required",
          message: "HAC login required.",
        });
      }
      session = new HacSession();
      await session.login(username, password);
      token = generateToken();
      sessionStore.set(token, { session, expiresAt: Date.now() + SESSION_TTL_MS });
    }

    let { expired, html } = await fetchClassworkHtml(session);

    // Cached session turned out to be stale — clear it and report
    // auth_required instead of silently failing. The frontend will
    // re-prompt for credentials.
    if (expired && usedCache) {
      sessionStore.delete(existingToken);
      return res.status(401).json({
        error: "auth_required",
        message: "Your HAC session expired — please log in again.",
      });
    }
    if (expired) {
      return res.status(502).json({
        error: "hac_error",
        message: "HAC rejected the login unexpectedly.",
      });
    }

    const courses = parseClasswork(html);
    const mapped = mapToGradeway(courses);

    if (!usedCache) {
      const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
      res.setHeader(
        "Set-Cookie",
        `gradewaySession=${token}; HttpOnly; Path=/; Max-Age=${SESSION_TTL_MS / 1000}; SameSite=Strict${secureFlag}`
      );
    }
    res.json(mapped);
  } catch (err) {
    console.error("Sync error:", err.message);
    res.status(500).json({ error: "sync_failed", message: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Gradeway running at http://localhost:${PORT}`);
});
