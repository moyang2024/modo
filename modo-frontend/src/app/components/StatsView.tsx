import { useMemo } from "react";
import { motion } from "motion/react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Legend,
} from "recharts";
import { TrendingUp, Award, Calendar as CalIcon } from "lucide-react";
import type { Todo } from "./TodoList";

interface StatsViewProps {
  todosByDate: Record<string, Todo[]>;
}

function toKey(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const PRIORITY_COLORS = {
  low: "#fcd34d",
  mid: "#fb923c",
  high: "#f43f5e",
};

export function StatsView({ todosByDate }: StatsViewProps) {
  const today = new Date();

  const weekData = useMemo(() => {
    const arr: { day: string; 完成: number; 待办: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const list = todosByDate[toKey(d)] ?? [];
      const done = list.filter((t) => t.done).length;
      const label = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
      arr.push({ day: label, 完成: done, 待办: list.length - done });
    }
    return arr;
  }, [todosByDate]);

  const monthTrend = useMemo(() => {
    const arr: { date: string; 完成率: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const list = todosByDate[toKey(d)] ?? [];
      const rate = list.length
        ? Math.round((list.filter((t) => t.done).length / list.length) * 100)
        : 0;
      arr.push({ date: `${d.getMonth() + 1}/${d.getDate()}`, 完成率: rate });
    }
    return arr;
  }, [todosByDate]);

  const priorityData = useMemo(() => {
    const counts = { low: 0, mid: 0, high: 0 };
    Object.values(todosByDate).forEach((list) =>
      list.forEach((t) => counts[t.priority]++)
    );
    return [
      { name: "悠闲", value: counts.low, color: PRIORITY_COLORS.low },
      { name: "常规", value: counts.mid, color: PRIORITY_COLORS.mid },
      { name: "紧急", value: counts.high, color: PRIORITY_COLORS.high },
    ];
  }, [todosByDate]);

  const totalTodos = Object.values(todosByDate).flat().length;
  const totalDone = Object.values(todosByDate)
    .flat()
    .filter((t) => t.done).length;
  const overallRate = totalTodos
    ? Math.round((totalDone / totalTodos) * 100)
    : 0;
  const activeDays = Object.values(todosByDate).filter((l) => l.length).length;

  const summaryCards = [
    {
      label: "整体完成率",
      value: `${overallRate}%`,
      icon: Award,
      grad: "from-orange-400 to-amber-400",
    },
    {
      label: "累计完成",
      value: totalDone,
      icon: TrendingUp,
      grad: "from-emerald-400 to-teal-400",
    },
    {
      label: "活跃天数",
      value: activeDays,
      icon: CalIcon,
      grad: "from-rose-400 to-orange-500",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        {summaryCards.map((s, i) => {
          const Icon = s.icon;
          return (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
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
              <div className="mt-1 bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-2xl text-transparent">
                {s.value}
              </div>
            </motion.div>
          );
        })}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="rounded-3xl border border-orange-100/70 bg-white/80 p-6 shadow-[0_10px_40px_-15px_rgba(251,146,60,0.25)] backdrop-blur"
      >
        <div className="mb-1 text-xs tracking-[0.3em] text-orange-400/80">
          WEEKLY
        </div>
        <h3 className="mb-4 text-stone-800">本周完成情况</h3>
        <div className="mb-4 flex items-center gap-4 text-xs text-stone-500">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-orange-400 to-amber-400 shadow-sm shadow-orange-300" />
            已完成
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-100 ring-1 ring-orange-200" />
            待办
          </div>
        </div>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weekData}
              barCategoryGap="32%"
              margin={{ top: 24, right: 8, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="doneGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="100%" stopColor="#fbbf24" />
                </linearGradient>
                <linearGradient id="pendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffedd5" />
                  <stop offset="100%" stopColor="#fff7ed" />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                strokeDasharray="4 6"
                stroke="#fed7aa"
                opacity={0.5}
              />
              <XAxis
                dataKey="day"
                stroke="transparent"
                tick={{ fill: "#a8a29e", fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                interval={0}
              />
              <YAxis hide allowDecimals={false} />
              <Tooltip
                cursor={{ fill: "rgba(251,146,60,0.06)", radius: 12 }}
                contentStyle={{
                  borderRadius: 14,
                  border: "1px solid #fed7aa",
                  background: "rgba(255,255,255,0.95)",
                  boxShadow: "0 10px 30px -10px rgba(251,146,60,0.3)",
                  fontSize: 12,
                }}
                labelStyle={{ color: "#9a3412" }}
              />
              <Bar
                dataKey="待办"
                stackId="a"
                fill="url(#pendGrad)"
                radius={[10, 10, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="完成"
                stackId="a"
                fill="url(#doneGrad)"
                radius={[10, 10, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="md:col-span-3 rounded-3xl border border-orange-100/70 bg-white/80 p-6 shadow-[0_10px_40px_-15px_rgba(251,146,60,0.25)] backdrop-blur"
        >
          <div className="mb-1 text-xs tracking-[0.3em] text-orange-400/80">
            TREND
          </div>
          <h3 className="mb-4 text-stone-800">14 天完成率走势</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthTrend} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="rateGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fb923c" stopOpacity={0.6} />
                    <stop offset="100%" stopColor="#fb923c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#fed7aa" opacity={0.4} />
                <XAxis dataKey="date" stroke="#a8a29e" fontSize={11} />
                <YAxis stroke="#a8a29e" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #fed7aa",
                    background: "rgba(255,255,255,0.95)",
                  }}
                  formatter={(v: number) => `${v}%`}
                />
                <Area
                  type="monotone"
                  dataKey="完成率"
                  stroke="#fb923c"
                  strokeWidth={2.5}
                  fill="url(#rateGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="md:col-span-2 rounded-3xl border border-orange-100/70 bg-white/80 p-6 shadow-[0_10px_40px_-15px_rgba(251,146,60,0.25)] backdrop-blur"
        >
          <div className="mb-1 text-xs tracking-[0.3em] text-orange-400/80">
            PRIORITY
          </div>
          <h3 className="mb-4 text-stone-800">优先级分布</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={priorityData}
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {priorityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #fed7aa",
                    background: "rgba(255,255,255,0.95)",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
