import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronLeft, ChevronRight, Moon } from "lucide-react";
import { getLunarInfo, getLunarDisplay } from "../utils/lunar";

interface CalendarCardProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  todoCountByDate: Record<string, { total: number; done: number }>;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function toKey(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function CalendarCard({
  selectedDate,
  onSelectDate,
  todoCountByDate,
}: CalendarCardProps) {
  const [viewDate, setViewDate] = useState(
    new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const [showLunar, setShowLunar] = useState(false);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const today = new Date();

  const firstDayWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: { date: Date; inMonth: boolean }[] = [];
  for (let i = firstDayWeek - 1; i >= 0; i--) {
    cells.push({
      date: new Date(year, month - 1, daysInPrevMonth - i),
      inMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), inMonth: true });
  }
  while (cells.length % 7 !== 0 || cells.length < 42) {
    const last = cells[cells.length - 1].date;
    cells.push({
      date: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1),
      inMonth: false,
    });
    if (cells.length >= 42) break;
  }

  const lunarMap = useMemo(() => {
    if (!showLunar) return new Map<number, ReturnType<typeof getLunarInfo>>();
    const map = new Map<number, ReturnType<typeof getLunarInfo>>();
    cells.forEach((cell, idx) => {
      map.set(idx, getLunarInfo(cell.date));
    });
    return map;
  }, [year, month, showLunar]);

  const goPrev = () => setViewDate(new Date(year, month - 1, 1));
  const goNext = () => setViewDate(new Date(year, month + 1, 1));

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-gradient-to-br from-white via-orange-50/40 to-amber-50/60 p-6 shadow-[0_10px_40px_-12px_rgba(251,146,60,0.25)] backdrop-blur"
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-orange-300/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-amber-200/30 blur-3xl" />

      <div className="relative mb-5 flex items-center justify-between">
        <div>
          <div className="text-xs tracking-[0.3em] text-orange-400/80">CALENDAR</div>
          <h2 className="mt-1 bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-transparent">
            {year} 年 {month + 1} 月
          </h2>
        </div>
        <div className="flex gap-2">
          <motion.button
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            onClick={goPrev}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-orange-200/70 bg-white/70 text-orange-500 shadow-sm transition hover:bg-orange-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            onClick={goNext}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-orange-200/70 bg-white/70 text-orange-500 shadow-sm transition hover:bg-orange-50"
          >
            <ChevronRight className="h-4 w-4" />
          </motion.button>
        </div>
      </div>

      <div className="relative mb-2 grid grid-cols-7 gap-1">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="py-2 text-center text-xs text-orange-400/70"
          >
            {w}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${year}-${month}`}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
          className="relative grid grid-cols-7 gap-1"
        >
          {cells.map(({ date, inMonth }, idx) => {
            const selected = isSameDay(date, selectedDate);
            const isToday = isSameDay(date, today);
            const stat = todoCountByDate[toKey(date)];
            const hasTodo = stat && stat.total > 0;
            const allDone = stat && stat.total > 0 && stat.done === stat.total;

            const lunarInfo = showLunar ? lunarMap.get(idx) : null;
            const hasFestival = !!lunarInfo?.festival;
            const hasSolarTerm = !hasFestival && !!lunarInfo?.solarTerm;
            const holiday = (hasFestival || lunarInfo?.isHoliday) ?? false;
            const lunarText = lunarInfo ? getLunarDisplay(lunarInfo) : "";

            let lunarColor = "";
            if (lunarInfo) {
              if (selected) {
                lunarColor = "text-white/80";
              } else if (hasFestival || holiday) {
                lunarColor = "text-red-600";
              } else if (hasSolarTerm) {
                lunarColor = "text-green-600";
              } else {
                lunarColor = "text-stone-400";
              }
            }

            return (
              <motion.button
                key={idx}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => onSelectDate(date)}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-2xl text-sm transition-all ${
                  selected
                    ? "bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-300/50"
                    : inMonth
                    ? "text-stone-700 hover:bg-orange-100/60"
                    : "text-stone-300"
                } ${
                  holiday && !selected ? "bg-red-50/60" : ""
                } ${isToday && !selected ? "ring-1 ring-orange-300" : ""}`}
              >
                <span className={showLunar ? "-translate-y-0.5" : ""}>
                  {date.getDate()}
                </span>
                {showLunar && lunarInfo && (
                  <span
                    className={`mt-0 text-[10px] leading-none ${lunarColor}`}
                  >
                    {lunarText}
                  </span>
                )}
                {hasTodo && (
                  <span
                    className={`mt-0.5 h-1 w-1 rounded-full ${
                      selected
                        ? "bg-white"
                        : allDone
                        ? "bg-emerald-400"
                        : "bg-orange-400"
                    }`}
                  />
                )}
              </motion.button>
            );
          })}
        </motion.div>
      </AnimatePresence>

      <div className="relative mt-3 flex justify-end">
        <button
          onClick={() => setShowLunar(!showLunar)}
          className={`cursor-pointer flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs transition ${
            showLunar
              ? "bg-orange-100 text-orange-600"
              : "bg-stone-100 text-stone-400 hover:text-stone-500"
          }`}
        >
          <Moon className="h-3 w-3" />
          农历/节假日
        </button>
      </div>
    </motion.div>
  );
}
