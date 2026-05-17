export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
}

export interface TodoRow {
  id: string;
  user_id: string;
  text: string;
  done: number;
  priority: "low" | "mid" | "high";
  date: string;
  created_at: string;
  updated_at: string;
}

export interface AuthPayload {
  userId: string;
}
