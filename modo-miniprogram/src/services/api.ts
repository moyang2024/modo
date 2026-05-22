import { request } from "./request";

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string | null;
    avatar: string | null;
  };
}

export interface TodoResponse {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
}

export const api = {
  wechatLogin: (code: string) =>
    request<AuthResponse>({
      url: "/auth/wechat-login",
      method: "POST",
      data: { code },
    }),

  getTodos: (params?: { date?: string; from?: string; to?: string }) => {
    const qs: string[] = [];
    if (params?.date) qs.push(`date=${params.date}`);
    if (params?.from) qs.push(`from=${params.from}`);
    if (params?.to) qs.push(`to=${params.to}`);
    return request<Record<string, TodoResponse[]>>({
      url: `/todos${qs.length ? "?" + qs.join("&") : ""}`,
    });
  },

  createTodo: (data: {
    text: string;
    priority: string;
    date: string;
  }) =>
    request<TodoResponse>({
      url: "/todos",
      method: "POST",
      data,
    }),

  updateTodo: (
    id: string,
    updates: Partial<{ text: string; done: boolean; priority: string }>
  ) =>
    request<TodoResponse>({
      url: `/todos/${id}`,
      method: "PUT",
      data: updates,
    }),

  deleteTodo: (id: string) =>
    request<{ success: boolean }>({
      url: `/todos/${id}`,
      method: "DELETE",
    }),

  subscribeNotification: (tickset: string) =>
    request<{ success: boolean }>({
      url: "/notifications/subscribe",
      method: "POST",
      data: { tickset },
    }),

  getSettings: () =>
    request<{ dailyReminderEnabled: boolean; dailyReminderTime: string }>({
      url: "/settings",
    }),
};
