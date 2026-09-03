// hac-client.js
//
// A minimal, reusable client for Katy ISD's Home Access Center.
// Confirmed working (Aug 2026): classic username/password login via
// POST to /HomeAccess/Account/LogOn, no MFA required for this account.
//
// This is the module the eventual backend server will import — keep
// diagnostic/exploration code out of this file and in separate
// throwaway scripts instead.

const cheerio = require("cheerio");

const BASE_URL = "https://homeaccess.katyisd.org/HomeAccess";
const LOGIN_PAGE_URL = `${BASE_URL}/Account/LogOn?ReturnUrl=%2fHomeAccess%2f`;
const LOGIN_POST_URL = `${BASE_URL}/Account/LogOn`;

class HacSession {
  constructor() {
    this.jar = {}; // cookie name -> value, accumulated across every request
  }

  _updateJar(res) {
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    raw.forEach((c) => {
      const [pair] = c.split(";");
      const [name, ...rest] = pair.split("=");
      this.jar[name.trim()] = rest.join("=");
    });
  }

  _cookieHeader() {
    return Object.entries(this.jar)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  // Fetch any HAC path using this session's cookies. Pass a full URL or
  // a path starting with "/" (relative to BASE_URL).
  async fetch(path, options = {}) {
    const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: { ...(options.headers || {}), Cookie: this._cookieHeader() },
    });
    this._updateJar(res);
    return res;
  }

  // Logs in. Throws if credentials are rejected or if the login gets
  // redirected to an SSO/MFA flow instead of straight into HAC.
  async login(username, password) {
    // Step 1: load the login page. We pull EVERY hidden field generically
    // (anti-forgery tokens, district-specific flags, etc.) instead of
    // hardcoding names, since these can rotate or change per district.
    const loginPageRes = await fetch(LOGIN_PAGE_URL);
    this._updateJar(loginPageRes);
    const html = await loginPageRes.text();
    const $ = cheerio.load(html);

    const form = new URLSearchParams();
    $('input[type="hidden"]').each((_, el) => {
      const name = $(el).attr("name");
      const value = $(el).attr("value") || "";
      if (name) form.set(name, value);
    });
    form.set("LogOnDetails.UserName", username);
    form.set("LogOnDetails.Password", password);

    // Step 2: submit the login form.
    const loginRes = await fetch(LOGIN_POST_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: this._cookieHeader(),
      },
      body: form.toString(),
      redirect: "manual",
    });
    this._updateJar(loginRes);

    const location = loginRes.headers.get("location") || "";

    if (location.toLowerCase().includes("classlink") || location.toLowerCase().includes("mykaty")) {
      throw new Error("Redirected to SSO/MFA — classic login no longer works for this account.");
    }
    if (loginRes.status !== 302 || location.toLowerCase().includes("logon")) {
      throw new Error(`Login was rejected (status ${loginRes.status}). Check credentials.`);
    }

    return true;
  }
}

module.exports = { HacSession, BASE_URL };
