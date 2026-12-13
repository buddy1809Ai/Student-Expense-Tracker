export const EXPENSE_CATEGORIES = [
  "Food",
  "Travel",
  "Rent & PG",
  "Education",
  "Bills & Recharge",
  "Shopping",
  "Entertainment",
  "Health",
  "Other",
  "Uncategorized",
];

const TOKEN_KEY = "student_expense_token";

function getApiBaseUrl() {
  const url = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
  if (!url) {
    throw new Error("VITE_API_URL is not configured in frontend/.env");
  }
  // Ensure base URL ends with /api so paths match backend /api/* routes
  return url.endsWith("/api") ? url : `${url}/api`;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage access errors
  }
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Single fetch wrapper for the entire frontend.
 * Uses VITE_API_URL from env and attaches the stored JWT Bearer token automatically.
 */
export async function apiRequest(path, { method = "GET", body = null, signal } = {}) {
  const baseUrl = getApiBaseUrl();
  const token = getStoredToken();

  const headers = {};
  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw err;
    }
    throw new Error("Cannot reach backend server. Check that backend is running.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }

  return data;
}

export const authApi = {
  register: (payload) => apiRequest("/auth/register", { method: "POST", body: payload }),
  login: (payload) => apiRequest("/auth/login", { method: "POST", body: payload }),
  demo: () => apiRequest("/auth/demo", { method: "POST" }),
  me: () => apiRequest("/auth/me"),
};

export const expenseApi = {
  list: ({ month = "", category = "" } = {}) => {
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (category && category !== "All") params.set("category", category);
    const qs = params.toString();
    return apiRequest(`/expenses${qs ? `?${qs}` : ""}`);
  },
  create: (payload) => apiRequest("/expenses", { method: "POST", body: payload }),
  update: (id, payload) =>
    apiRequest(`/expenses/${encodeURIComponent(id)}`, { method: "PUT", body: payload }),
  remove: (id) => apiRequest(`/expenses/${encodeURIComponent(id)}`, { method: "DELETE" }),
  summary: (month = "") => {
    const qs = month ? `?month=${encodeURIComponent(month)}` : "";
    return apiRequest(`/expenses/summary${qs}`);
  },
  insights: (month = "") => {
    const qs = month ? `?month=${encodeURIComponent(month)}` : "";
    return apiRequest(`/expenses/insights${qs}`);
  },
};

export const budgetApi = {
  get: (month = "") => {
    const qs = month ? `?month=${encodeURIComponent(month)}` : "";
    return apiRequest(`/budget${qs}`);
  },
  save: ({ month = "", monthlyLimit }) =>
    apiRequest("/budget", { method: "PUT", body: { month, monthlyLimit } }),
  whatif: ({ category, reduction, month = "" }, { signal } = {}) => {
    const params = new URLSearchParams({
      category,
      reduction: String(reduction),
    });
    if (month) params.set("month", month);
    return apiRequest(`/budget/whatif?${params.toString()}`, { signal });
  },
};

export const aiApi = {
  suggestions: (month = "") =>
    apiRequest("/ai/suggestions", { method: "POST", body: month ? { month } : {} }),
};

const IST_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getTodayIstDate() {
  return IST_FORMATTER.format(new Date());
}

export function getCurrentIstMonth() {
  return getTodayIstDate().slice(0, 7);
}

export function formatInr(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

export function formatMonthLabel(monthStr) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthStr || "").trim());
  if (!match) return monthStr || "";
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate);
}

export function formatCurrencyText(text) {
  return String(text || "")
    .replace(/\bRs\.?\s*(?=\d)/g, "₹")
    .replace(/\/d(?![a-z])/gi, "/day");
}
