/* ============================================================
   ChimCode frontend API selection.

   Local-first by design: the app boots against the offline backend
   every time. A cloud instance is used only when the learner
   explicitly connects one from the Cloud screen (or passes
   ?server=https://... ). That keeps the Android app fully usable
   with no network and no account on someone else's server.
   ============================================================ */
(function () {
  const SERVER_KEY = "chimcode_server_url";
  const CLOUD_TOKEN_KEY = "chimcode_cloud_token";
  let mode = "local";
  let base = "";
  let desired = "";

  function read(key) {
    try { return localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }

  function write(key, value) {
    try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  function envServer() {
    const q = new URLSearchParams(location.search).get("server");
    if (q) return q.replace(/\/$/, "");
    if (typeof window.CHIMCODE_SERVER === "string") return window.CHIMCODE_SERVER.replace(/\/$/, "");
    return read(SERVER_KEY).replace(/\/$/, "");
  }

  function probe(url, ms) {
    return new Promise((resolve) => {
      if (!url) return resolve(false);
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      const timer = setTimeout(() => finish(false), ms || 1800);
      fetch(url + "/api/health", { method: "GET" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { clearTimeout(timer); finish(!!(d && d.status === "ok")); })
        .catch(() => { clearTimeout(timer); finish(false); });
    });
  }

  async function select() {
    desired = envServer();
    if (desired && await probe(desired, 1800)) {
      mode = "server";
      base = desired;
      return mode;
    }
    mode = "local";
    base = "";
    return mode;
  }

  async function serverCall(url, path, method, body, token) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = "Bearer " + token;
    const res = await fetch(url.replace(/\/$/, "") + "/api" + path, {
      method: method || "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) {
      const err = new Error((data && data.detail) || "Request failed");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  window.ChimAPI = {
    get mode() { return mode; },
    get serverUrl() { return base; },
    get desiredServer() { return desired; },
    get cloudToken() { return read(CLOUD_TOKEN_KEY); },

    setServer(url) {
      desired = (url || "").replace(/\/$/, "");
      write(SERVER_KEY, desired);
      base = desired;
      mode = desired ? "server" : "local";
      // The main API uses chimcode_token. When a cloud session exists, the
      // server account must become the active session, not just the base URL.
      if (desired) {
        const cloud = read(CLOUD_TOKEN_KEY);
        if (cloud) write("chimcode_token", cloud);
      } else {
        write("chimcode_token", "");
      }
    },

    async testServer(url) {
      return probe((url || "").replace(/\/$/, ""), 4000);
    },

    async call(path, method, body) {
      if (mode === "server" && base) {
        try {
          return await serverCall(base, path, method, body, read("chimcode_token"));
        } catch (e) {
          if (e && e.status) throw e;
          // The cloud dropped out. Never trap the learner: fall back to the
          // offline account and let the UI show that sync is paused.
          mode = "local";
          base = "";
        }
      }
      return window.ChimLocal.call(path, method, body);
    },

    // Cloud actions are explicit and always talk to the given instance.
    cloud: {
      async register(url, username, email, password) {
        const data = await serverCall(url, "/auth/register", "POST", { username, email, password }, "");
        write(CLOUD_TOKEN_KEY, data.token);
        return data;
      },
      async login(url, username, password) {
        const data = await serverCall(url, "/auth/login", "POST", { username, password }, "");
        write(CLOUD_TOKEN_KEY, data.token);
        return data;
      },
      logout() { write(CLOUD_TOKEN_KEY, ""); },
      async me(url) {
        return serverCall(url, "/me", "GET", null, read(CLOUD_TOKEN_KEY));
      },
      async push(url, snapshot) {
        return serverCall(url, "/sync", "POST", { snapshot }, read(CLOUD_TOKEN_KEY));
      },
      async pull(url) {
        return serverCall(url, "/sync/export", "GET", null, read(CLOUD_TOKEN_KEY));
      },
      async missions(url) {
        return serverCall(url, "/missions", "GET", null, read(CLOUD_TOKEN_KEY));
      },
    },

    async boot() {
      window.ChimLocal.init();
      await select();
      return mode;
    },
  };
})();
