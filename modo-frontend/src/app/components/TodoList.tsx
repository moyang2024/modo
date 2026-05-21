import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Check, Plus, Trash2, Pencil, Sparkles, Bell, BellRing } from "lucide-react";

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  date: string;
  reminder_time: string | null;
}

interface TodoListProps {
  date: Date;
  todos: Todo[];
  onAdd: (text: string, priority: Todo["priority"]) => void;
  onToggle: (id: string) => void;
  onUpdate: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onSetReminder: (id: string, time: string | null) => void;
}

const PRIORITY_STYLES: Record<Todo["priority"], string> = {
  low: "from-amber-200 to-orange-200",
  mid: "from-orange-300 to-orange-400",
  high: "from-orange-500 to-rose-500",
};

const PRIORITY_LABEL: Record<Todo["priority"], string> = {
  low: "悠闲",
  mid: "常规",
  high: "紧急",
};

function formatDate(d: Date) {
  const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
    d.getDay()
  ];
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${week}`;
}

export function TodoList({
  date,
  todos,
  onAdd,
  onToggle,
  onUpdate,
  onDelete,
  onSetReminder,
}: TodoListProps) {
  const [input, setInput] = useState("");
  const [priority, setPriority] = useState<Todo["priority"]>("mid");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [reminderTodoId, setReminderTodoId] = useState<string | null>(null);

  const handleAdd = () => {
    if (!input.trim()) return;
    onAdd(input.trim(), priority);
    setInput("");
  };

  const doneCount = todos.filter((t) => t.done).length;
  const progress = todos.length ? (doneCount / todos.length) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut", delay: 0.05 }}
      className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-white/80 p-6 shadow-[0_10px_40px_-15px_rgba(251,146,60,0.2)] backdrop-blur"
    >
      <div className="pointer-events-none absolute -right-10 -bottom-10 h-40 w-40 rounded-full bg-orange-200/30 blur-3xl" />

      <div className="relative mb-5 flex items-end justify-between">
        <div>
          <div className="flex items-center gap-2 whitespace-nowrap text-xs tracking-[0.3em] text-orange-400/80">
            <Sparkles className="h-3 w-3" />
            TODAY'S PLAN
          </div>
          <h2 className="mt-1 text-stone-800">{formatDate(date)}</h2>
          <p className="mt-1 text-sm text-stone-500">
            共 {todos.length} 项 · 已完成 {doneCount} 项
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-2 w-20 sm:w-32 overflow-hidden rounded-full bg-orange-100">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="h-full rounded-full bg-gradient-to-r from-orange-400 to-amber-400"
            />
          </div>
          <span className="text-sm text-orange-500">{Math.round(progress)}%</span>
        </div>
      </div>

      <div className="relative mb-5 flex flex-wrap gap-2 rounded-2xl border border-orange-100 bg-orange-50/40 p-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          placeholder="今天要做点什么呢..."
          className="min-w-0 flex-[1_1_100%] bg-transparent px-3 py-2 text-sm text-stone-700 outline-none placeholder:text-stone-400 sm:flex-[20_1_0%]"
        />
        <div className="flex flex-1 gap-1 sm:flex-initial">
          {(["low", "mid", "high"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPriority(p)}
              className={`flex-1 rounded-xl px-2 py-1.5 text-xs transition sm:flex-initial sm:px-3 ${
                priority === p
                  ? `bg-gradient-to-r ${PRIORITY_STYLES[p]} text-white shadow-sm`
                  : "text-stone-500 hover:bg-white"
              }`}
            >
              {PRIORITY_LABEL[p]}
            </button>
          ))}
        </div>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleAdd}
          className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-sm text-white shadow-md shadow-orange-300/40 sm:flex-initial"
        >
          <Plus className="h-4 w-4" />
          添加
        </motion.button>
      </div>

      <div className="relative space-y-2">
        <AnimatePresence initial={false}>
          {todos.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-12 text-stone-400"
            >
              <div className="mb-3 text-4xl">🍊</div>
              <p className="text-sm">今天还没有待办，先给自己泡杯茶吧</p>
            </motion.div>
          )}

          {todos.map((todo) => (
            <motion.div
              key={todo.id}
              layout
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20, height: 0 }}
              transition={{ duration: 0.25 }}
              className={`group flex items-center gap-3 rounded-2xl border border-orange-100/80 bg-gradient-to-r p-4 transition-all ${
                todo.done
                  ? "from-stone-50 to-stone-50 opacity-60"
                  : "from-white to-orange-50/30 hover:shadow-md hover:shadow-orange-200/40"
              }`}
            >
              <motion.button
                whileTap={{ scale: 0.85 }}
                onClick={() => onToggle(todo.id)}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                  todo.done
                    ? "border-orange-400 bg-gradient-to-br from-orange-400 to-amber-400"
                    : "border-orange-300 bg-white hover:border-orange-500"
                }`}
              >
                <AnimatePresence>
                  {todo.done && (
                    <motion.div
                      initial={{ scale: 0, rotate: -90 }}
                      animate={{ scale: 1, rotate: 0 }}
                      exit={{ scale: 0 }}
                    >
                      <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>

              <div
                className={`h-8 w-1 rounded-full bg-gradient-to-b ${
                  PRIORITY_STYLES[todo.priority]
                }`}
              />

              {editingId === todo.id ? (
                <input
                  autoFocus
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onBlur={() => {
                    if (editText.trim()) onUpdate(todo.id, editText.trim());
                    setEditingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      if (editText.trim()) onUpdate(todo.id, editText.trim());
                      setEditingId(null);
                    }
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  className="flex-1 rounded-lg border border-orange-200 bg-white px-2 py-1 text-sm outline-none focus:border-orange-400"
                />
              ) : (
                <span
                  onDoubleClick={() => {
                    setEditingId(todo.id);
                    setEditText(todo.text);
                  }}
                  className={`min-w-0 flex-1 break-words text-sm text-stone-700 ${
                    todo.done ? "text-stone-400 line-through" : ""
                  }`}
                >
                  {todo.text}
                </span>
              )}

              <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                <button
                  onClick={() => setReminderTodoId(reminderTodoId === todo.id ? null : todo.id)}
                  className={`rounded-lg p-1.5 ${
                    todo.reminder_time
                      ? "text-orange-500 hover:bg-orange-50"
                      : "text-stone-400 hover:bg-orange-50 hover:text-orange-500"
                  }`}
                >
                  {todo.reminder_time ? (
                    <BellRing className="h-3.5 w-3.5" />
                  ) : (
                    <Bell className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  onClick={() => {
                    setEditingId(todo.id);
                    setEditText(todo.text);
                  }}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-orange-50 hover:text-orange-500"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => onDelete(todo.id)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {reminderTodoId === todo.id && (
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    value={todo.reminder_time ?? ""}
                    onChange={(e) => {
                      if (e.target.value) {
                        onSetReminder(todo.id, e.target.value);
                      }
                    }}
                    className="w-24 rounded-lg border border-orange-200 bg-white px-2 py-1 text-xs outline-none focus:border-orange-400"
                  />
                  {todo.reminder_time && (
                    <button
                      onClick={() => {
                        onSetReminder(todo.id, null);
                        setReminderTodoId(null);
                      }}
                      className="rounded-lg px-1.5 py-1 text-xs text-stone-400 hover:bg-rose-50 hover:text-rose-500"
                    >
                      清除
                    </button>
                  )}
                  <button
                    onClick={() => setReminderTodoId(null)}
                    className="rounded-lg px-1.5 py-1 text-xs text-stone-400 hover:bg-orange-50"
                  >
                    收起
                  </button>
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
