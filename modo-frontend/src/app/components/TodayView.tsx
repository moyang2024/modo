import { motion } from "motion/react";
import { Flame, Target, CheckCircle2 } from "lucide-react";
import { TodoList, type Todo } from "./TodoList";

interface TodayViewProps {
  todos: Todo[];
  onAdd: (text: string, priority: Todo["priority"]) => void;
  onToggle: (id: string) => void;
  onUpdate: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onSetReminder: (id: string, time: string | null) => void;
}

export function TodayView({
  todos,
  onAdd,
  onToggle,
  onUpdate,
  onDelete,
  onSetReminder,
}: TodayViewProps) {
  const today = new Date();
  const done = todos.filter((t) => t.done).length;
  const high = todos.filter((t) => t.priority === "high" && !t.done).length;
  const remaining = todos.length - done;

  const stats = [
    {
      label: "待完成",
      value: remaining,
      icon: Target,
      grad: "from-orange-400 to-amber-400",
    },
    {
      label: "已完成",
      value: done,
      icon: CheckCircle2,
      grad: "from-emerald-400 to-teal-400",
    },
    {
      label: "紧急项",
      value: high,
      icon: Flame,
      grad: "from-rose-400 to-orange-500",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        {stats.map((s, i) => {
          const Icon = s.icon;
          return (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08, duration: 0.4 }}
              whileHover={{ y: -3 }}
              className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-white/80 p-5 shadow-[0_10px_30px_-15px_rgba(251,146,60,0.3)] backdrop-blur"
            >
              <div
                className={`pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br ${s.grad} opacity-20 blur-2xl`}
              />
              <div
                className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${s.grad} text-white shadow-md`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="text-xs text-stone-500">{s.label}</div>
              <motion.div
                key={s.value}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="mt-1 bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-2xl text-transparent"
              >
                {s.value}
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      <TodoList
        date={today}
        todos={todos}
        onAdd={onAdd}
        onToggle={onToggle}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onSetReminder={onSetReminder}
      />
    </div>
  );
}
