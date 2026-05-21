const BASE = "/api";

const TOKEN_KEY = "modo-token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  // 401 on auth endpoints means bad credentials, not expired token
  const isAuthEndpoint = path.startsWith("/auth/");
  if (res.status === 401 && !isAuthEndpoint) {
    clearToken();
    localStorage.removeItem("modo-user");
    window.location.href = "/login";
    throw new Error("登录已过期，请重新登录");
  }

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data as T;
}

// Auth
export interface AuthResponse {
  token: string;
  user: { id: string; name: string; email: string; avatar?: string };
}

export const api = {
  sendCode: (email: string, type: "register" | "reset" = "register") =>
    request<{ message: string }>("/auth/send-code", {
      method: "POST",
      body: JSON.stringify({ email, type }),
    }),

  resetPassword: (email: string, code: string, newPassword: string) =>
    request<{ message: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ email, code, newPassword }),
    }),

  register: (name: string, email: string, password: string, code: string) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, code }),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  // Todos
  getTodos: (params?: { date?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set("date", params.date);
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    const query = qs.toString();
    return request<Record<string, TodoResponse[]>>(
      `/todos${query ? `?${query}` : ""}`
    );
  },

  createTodo: (text: string, priority: string, date: string, reminder_time?: string | null) =>
    request<TodoResponse>("/todos", {
      method: "POST",
      body: JSON.stringify({ text, priority, date, reminder_time: reminder_time ?? null }),
    }),

  updateTodo: (
    id: string,
    updates: Partial<{ text: string; done: boolean; priority: string; reminder_time: string | null }>
  ) =>
    request<TodoResponse>(`/todos/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    }),

  deleteTodo: (id: string) =>
    request<{ success: boolean }>(`/todos/${id}`, { method: "DELETE" }),

  getChangelogs: () => request<ChangelogEntry[]>("/changelogs"),

  // Settings
  getSettings: () =>
    request<{ dailyReminderEnabled: boolean; dailyReminderTime: string }>("/settings"),

  updateSettings: (settings: { dailyReminderEnabled?: boolean; dailyReminderTime?: string }) =>
    request<{ dailyReminderEnabled: boolean; dailyReminderTime: string }>("/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),

  // Notifications
  checkNotifications: () =>
    request<{
      todos: { id: string; text: string; priority: string; date: string }[];
      daily: { shouldNotify: boolean; total: number; urgent: number };
    }>("/notifications/check"),
};

export interface ChangelogEntry {
  version: string;
  date: string;
  text: string;
}

export interface TodoResponse {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
}
