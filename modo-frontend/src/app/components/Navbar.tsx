import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CalendarDays, ListTodo, BarChart3, LogOut, Sparkles, Info, Settings } from "lucide-react";
import { useAuth } from "./AuthContext";
import { AboutDialog } from "./AboutDialog";

export type ViewId = "today" | "calendar" | "stats" | "settings";

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof ListTodo }[] = [
  { id: "today", label: "今日", icon: ListTodo },
  { id: "calendar", label: "日历", icon: CalendarDays },
  { id: "stats", label: "统计", icon: BarChart3 },
];

interface NavbarProps {
  active: ViewId;
  onChange: (v: ViewId) => void;
}

export function Navbar({ active, onChange }: NavbarProps) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const initial = user?.name?.[0]?.toUpperCase() ?? "U";

  return (
    <>
      <motion.nav
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="sticky top-4 z-30 mx-auto mb-8 flex max-w-3xl items-center justify-between rounded-2xl border border-orange-100/70 bg-white/70 px-4 py-2.5 shadow-[0_10px_40px_-15px_rgba(251,146,60,0.3)] backdrop-blur-xl"
    >
      <div className="flex items-center gap-2">
        <motion.div
          whileHover={{ rotate: 15, scale: 1.1 }}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-amber-400 text-white shadow-md shadow-orange-300/40"
        >
          <Sparkles className="h-4 w-4" />
        </motion.div>
        <div className="hidden sm:block">
          <div className="bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-sm text-transparent">
            橘子の待办
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 rounded-2xl bg-orange-50/60 p-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChange(item.id)}
              className="relative rounded-xl px-3 py-1.5 text-sm transition"
            >
              {isActive && (
                <motion.div
                  layoutId="nav-active"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 shadow-md shadow-orange-300/40"
                />
              )}
              <span
                className={`relative flex items-center gap-1.5 ${
                  isActive ? "text-white" : "text-stone-500 hover:text-orange-500"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div ref={menuRef} className="relative">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setMenuOpen((o) => !o)}
          className="flex items-center gap-2 rounded-xl border border-orange-100 bg-white/80 py-1 pl-1 pr-3 transition hover:border-orange-300"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-orange-400 to-rose-400 text-xs text-white">
            {initial}
          </div>
          <span className="hidden text-sm text-stone-600 sm:block">
            {user?.name}
          </span>
        </motion.button>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-2xl border border-orange-100 bg-white/95 p-2 shadow-xl shadow-orange-200/30 backdrop-blur"
            >
              <div className="border-b border-orange-50 px-3 py-2">
                <div className="text-sm text-stone-700">{user?.name}</div>
                <div className="truncate text-xs text-stone-400">
                  {user?.email}
                </div>
              </div>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setAboutOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-stone-600 transition hover:bg-orange-50 hover:text-orange-500"
              >
                <Info className="h-4 w-4" />
                关于
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  onChange("settings");
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-stone-600 transition hover:bg-orange-50 hover:text-orange-500"
              >
                <Settings className="h-4 w-4" />
                设置
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-stone-600 transition hover:bg-rose-50 hover:text-rose-500"
              >
                <LogOut className="h-4 w-4" />
                退出登录
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.nav>
      <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
    </>
  );
}
