import { useMemo, useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Routes, Route, Navigate, useNavigate, useLocation } from "react-router";
import { CalendarCard } from "./components/CalendarCard";
import { TodoList, type Todo } from "./components/TodoList";
import { AuthProvider, useAuth } from "./components/AuthContext";
import { AuthPage } from "./components/AuthPage";
import { Navbar, type ViewId } from "./components/Navbar";
import { TodayView } from "./components/TodayView";
import { StatsView } from "./components/StatsView";
import { SettingsView } from "./components/SettingsView";
import { NotificationManager } from "./components/NotificationManager";
import { api } from "./api";

function toKey(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const VIEW_META: Record<ViewId, { eyebrow: string; title: string; sub: string }> = {
  today: {
    eyebrow: "TODAY · FOCUS",
    title: "今天想完成什么呢？",
    sub: "专注当下这一刻",
  },
  calendar: {
    eyebrow: "CALENDAR · PLAN",
    title: "在时间里慢慢规划",
    sub: "选一天，看看你的安排",
  },
  stats: {
    eyebrow: "STATS · INSIGHTS",
    title: "回顾你的努力轨迹",
    sub: "每一份完成都值得被看见",
  },
  settings: {
    eyebrow: "SETTINGS · CONFIG",
    title: "通知与提醒",
    sub: "按你的节奏来",
  },
};

const PATH_TO_VIEW: Record<string, ViewId> = {
  "/today": "today",
  "/calendar": "calendar",
  "/stats": "stats",
  "/settings": "settings",
};
const VIEW_TO_PATH: Record<ViewId, string> = {
  today: "/today",
  calendar: "/calendar",
  stats: "/stats",
  settings: "/settings",
};

function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const view = PATH_TO_VIEW[location.pathname] ?? "today";

  const today = new Date();
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [todosByDate, setTodosByDate] = useState<Record<string, Todo[]>>({});

  const loadTodos = useCallback(async () => {
    try {
      const data = await api.getTodos();
      setTodosByDate(data as Record<string, Todo[]>);
    } catch (err) {
      console.error("Failed to load todos:", err);
    }
  }, []);

  useEffect(() => {
    loadTodos();
  }, [loadTodos]);

  const key = toKey(selectedDate);
  const todayKey = toKey(today);
  const todos = todosByDate[key] ?? [];
  const todayTodos = todosByDate[todayKey] ?? [];

  const countMap = useMemo(() => {
    const map: Record<string, { total: number; done: number }> = {};
    for (const [k, list] of Object.entries(todosByDate)) {
      map[k] = { total: list.length, done: list.filter((t) => t.done).length };
    }
    return map;
  }, [todosByDate]);

  const makeHandlers = (targetKey: string) => ({
    onAdd: async (text: string, priority: Todo["priority"]) => {
      try {
        const todo = await api.createTodo(text, priority, targetKey);
        setTodosByDate((prev) => ({
          ...prev,
          [targetKey]: [...(prev[targetKey] ?? []), todo],
        }));
      } catch (err) {
        console.error("Failed to add todo:", err);
      }
    },
    onToggle: async (id: string) => {
      const current = todosByDate[targetKey]?.find((t) => t.id === id);
      if (!current) return;
      const newDone = !current.done;
      setTodosByDate((prev) => ({
        ...prev,
        [targetKey]: (prev[targetKey] ?? []).map((t) =>
          t.id === id ? { ...t, done: newDone } : t
        ),
      }));
      try {
        await api.updateTodo(id, { done: newDone });
      } catch {
        setTodosByDate((prev) => ({
          ...prev,
          [targetKey]: (prev[targetKey] ?? []).map((t) =>
            t.id === id ? { ...t, done: !newDone } : t
          ),
        }));
      }
    },
    onUpdate: async (id: string, text: string) => {
      setTodosByDate((prev) => ({
        ...prev,
        [targetKey]: (prev[targetKey] ?? []).map((t) =>
          t.id === id ? { ...t, text } : t
        ),
      }));
      try {
        await api.updateTodo(id, { text });
      } catch {
        await loadTodos();
      }
    },
    onDelete: async (id: string) => {
      const backup = todosByDate[targetKey] ?? [];
      setTodosByDate((prev) => ({
        ...prev,
        [targetKey]: (prev[targetKey] ?? []).filter((t) => t.id !== id),
      }));
      try {
        await api.deleteTodo(id);
      } catch {
        setTodosByDate((prev) => ({ ...prev, [targetKey]: backup }));
      }
    },
    onSetReminder: async (id: string, reminder_time: string | null) => {
      setTodosByDate((prev) => ({
        ...prev,
        [targetKey]: (prev[targetKey] ?? []).map((t) =>
          t.id === id ? { ...t, reminder_time } : t
        ),
      }));
      try {
        await api.updateTodo(id, { reminder_time });
      } catch {
        await loadTodos();
      }
    },
  });

  const todayHandlers = makeHandlers(todayKey);
  const calendarHandlers = makeHandlers(key);

  const setView = (v: ViewId) => navigate(VIEW_TO_PATH[v]);
  const meta = VIEW_META[view];

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-orange-50 via-amber-50/50 to-rose-50/40">
      <div className="pointer-events-none absolute -left-32 top-10 h-96 w-96 rounded-full bg-orange-200/30 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-amber-200/40 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-rose-100/40 blur-[120px]" />

      <div className="relative px-6 pt-4 pb-10">
        <Navbar active={view} onChange={setView} />
        <NotificationManager />

        <div className="mx-auto max-w-3xl">
          <AnimatePresence mode="wait">
            <motion.header
              key={`header-${view}`}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="mb-8 flex items-end justify-between"
            >
              <div>
                <div className="text-xs tracking-[0.4em] text-orange-400">
                  {meta.eyebrow}
                </div>
                <h1 className="mt-1 bg-gradient-to-r from-orange-600 via-amber-500 to-rose-400 bg-clip-text text-transparent">
                  {meta.title}
                </h1>
              </div>
              <div className="hidden text-right text-sm text-stone-500 sm:block">
                {meta.sub} · {user?.name}
              </div>
            </motion.header>
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              {view === "today" && (
                <TodayView todos={todayTodos} {...todayHandlers} />
              )}

              {view === "calendar" && (
                <div className="space-y-6">
                  <CalendarCard
                    selectedDate={selectedDate}
                    onSelectDate={setSelectedDate}
                    todoCountByDate={countMap}
                  />
                  <TodoList
                    date={selectedDate}
                    todos={todos}
                    {...calendarHandlers}
                  />
                </div>
              )}

              {view === "stats" && <StatsView todosByDate={todosByDate} />}

              {view === "settings" && <SettingsView />}
            </motion.div>
          </AnimatePresence>

          <motion.footer
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="mt-10 text-center text-xs text-stone-400"
          >
            慢一点也没关系，把握节奏的人才走得最远 🌿
          </motion.footer>
        </div>
      </div>
    </div>
  );
}

function LoginRoute() {
  const { user, init } = useAuth();
  const location = useLocation();
  if (init) return null;
  if (user) {
    const from = new URLSearchParams(location.search).get("from") || "/today";
    return <Navigate to={from} replace />;
  }
  return <AuthPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route
          path="/today"
          element={(
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          )}
        />
        <Route
          path="/calendar"
          element={(
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          )}
        />
        <Route
          path="/stats"
          element={(
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          )}
        />
        <Route
          path="/settings"
          element={(
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          )}
        />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Routes>
      <footer className="flex flex-col items-center justify-center gap-2 border-t border-orange-100/60 bg-white/30 px-4 py-3 text-xs text-stone-400 backdrop-blur-sm sm:flex-row sm:gap-8 sm:px-6">
        <a
          href="https://beian.miit.gov.cn/"
          target="_blank"
          rel="noreferrer"
          className="transition hover:text-stone-500"
        >
          京ICP备xxxxxxxx号-1
        </a>
        <p>&copy; 2026 墨阳 moyanghualing@163.com</p>
      </footer>
    </AuthProvider>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, init } = useAuth();
  const location = useLocation();
  if (init) return null;
  if (!user) {
    const to = location.pathname === "/login" ? "/login" : `/login?from=${encodeURIComponent(location.pathname)}`;
    return <Navigate to={to} replace />;
  }
  return <>{children}</>;
}
