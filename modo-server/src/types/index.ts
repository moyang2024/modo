export interface User {
  id: string;
  name: string;
  email?: string | null;
  avatar?: string;
  openid?: string | null;
}

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
}

export interface TodoRow {
  id: string;
  user_id: string;
  text: string;
  done: number;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
  created_at: string;
  updated_at: string;
}

export interface SettingsRow {
  user_id: string;
  daily_reminder_enabled: number;
  daily_reminder_time: string;
}

export interface AuthPayload {
  userId: string;
}

export interface SubscribeTokenRow {
  id: string;
  user_id: string;
  tickset: string;
  created_at: string;
}

export interface NotificationLogRow {
  id: string;
  user_id: string;
  sent_at: string;
  status: string;
}
