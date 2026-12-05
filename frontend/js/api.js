/**
 * API client for Weather Journal.
 * Configure API_BASE for deployed backend. For local dev, defaults to same host:5000.
 */
(function () {
  const metaApi = document.querySelector('meta[name="api-base"]');
  const fromMeta = metaApi && metaApi.content ? metaApi.content.trim() : "";
  const fromWindow = (window.WJ_API_BASE || "").trim();
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const defaultLocal = "http://127.0.0.1:5000/api";
  // When deployed on GitHub Pages, set window.WJ_API_BASE in a small config script or replace this.
  const API_BASE = (fromWindow || fromMeta || (isLocal ? defaultLocal : "")).replace(/\/$/, "");

  let csrfToken = null;

  function getApiBase() {
    if (!API_BASE) {
      throw new Error("API base URL is not configured. Set window.WJ_API_BASE to your backend URL.");
    }
    return API_BASE;
  }

  async function fetchCsrf() {
    const res = await fetch(getApiBase() + "/auth/csrf-token", {
      credentials: "include",
    });
    if (!res.ok) throw new Error("Could not init session.");
    const data = await res.json();
    csrfToken = data.csrf_token;
    return csrfToken;
  }

  async function ensureCsrf() {
    if (csrfToken) return csrfToken;
    return fetchCsrf();
  }

  async function request(path, options = {}) {
    const {
      method = "GET",
      body = null,
      auth = true,
      retry = true,
    } = options;

    const headers = { "Accept": "application/json" };
    const opts = { method, headers, credentials: "include" };

    if (body !== null) {
      headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    if (method !== "GET" && method !== "HEAD") {
      const token = await ensureCsrf();
      headers["X-CSRF-Token"] = token;
    }

    let res;
    try {
      res = await fetch(getApiBase() + path, opts);
    } catch (e) {
      const err = new Error("Network error. Please check your connection and API server.");
      err.status = 0;
      throw err;
    }

    // If CSRF token expired/invalid, refresh once
    if (res.status === 400 && retry && method !== "GET") {
      let payload = null;
      try { payload = await res.clone().json(); } catch (_) {}
      if (payload && payload.error && payload.error.toLowerCase().includes("csrf")) {
        csrfToken = null;
        await ensureCsrf();
        return request(path, { ...options, retry: false });
      }
    }

    let data = null;
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await res.json();
    } else {
      data = { error: await res.text() };
    }

    if (!res.ok) {
      const err = new Error((data && data.error) || "Request failed.");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  window.WJApi = {
    getApiBase,
    request,
    fetchCsrf,
    getMe: () => request("/auth/me"),
    login: (payload) => request("/auth/login", { method: "POST", body: payload }),
    register: (payload) => request("/auth/register", { method: "POST", body: payload }),
    logout: () => request("/auth/logout", { method: "POST", body: {} }),
    getWeather: (city) => request("/weather?city=" + encodeURIComponent(city)),
    listNotes: () => request("/notes"),
    createNote: (payload) => request("/notes", { method: "POST", body: payload }),
    updateNote: (id, payload) => request("/notes/" + id, { method: "PUT", body: payload }),
    deleteNote: (id) => request("/notes/" + id, { method: "DELETE" }),
    getStats: () => request("/stats"),
  };
})();
