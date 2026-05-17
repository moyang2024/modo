import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, setToken, getToken, clearToken } from "../api";

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}

interface AuthContextValue {
  user: User | null;
  init: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, code: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const USER_KEY = "modo-user";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [init, setInit] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem(USER_KEY);
    if (saved && getToken()) {
      try { setUser(JSON.parse(saved)); } catch {}
    }
    setInit(false);
  }, []);

  const persist = (u: User | null, token?: string) => {
    setUser(u);
    if (u && token) {
      setToken(token);
      localStorage.setItem(USER_KEY, JSON.stringify(u));
    } else {
      clearToken();
      localStorage.removeItem(USER_KEY);
    }
  };

  const register = async (name: string, email: string, password: string, code: string) => {
    const res = await api.register(name, email, password, code);
    persist(res.user, res.token);
  };

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    persist(res.user, res.token);
  };

  const logout = () => persist(null);

  return (
    <AuthContext.Provider value={{ user, init, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
