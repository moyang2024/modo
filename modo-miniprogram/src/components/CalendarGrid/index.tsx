import { View, Text } from "@tarojs/components";
import { FC, useState, useMemo } from "react";
import { getLunarInfo, getLunarDisplay, LunarInfo } from "../../utils/lunar";
import { toDateKey } from "../../utils/date";
import "./index.scss";

interface CalendarGridProps {
  selectedDate: string;
  todoCountByDate: Record<string, { total: number; done: number }>;
  onSelectDate: (date: string) => void;
  showLunar: boolean;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function getDaysInMonth(year: number, month: number) {
  const firstDayWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: { date: Date; inMonth: boolean }[] = [];
  for (let i = firstDayWeek - 1; i >= 0; i--) {
    cells.push({ date: new Date(year, month - 1, daysInPrevMonth - i), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), inMonth: true });
  }
  while (cells.length < 42) {
    const last = cells[cells.length - 1].date;
    cells.push({
      date: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1),
      inMonth: false,
    });
  }
  return cells;
}

const CalendarGrid: FC<CalendarGridProps> = ({ selectedDate, todoCountByDate, onSelectDate, showLunar }) => {
  const sel = new Date(selectedDate + "T00:00:00");
  const [viewYear, setViewYear] = useState(sel.getFullYear());
  const [viewMonth, setViewMonth] = useState(sel.getMonth());

  const today = new Date();
  const todayStr = toDateKey(today);

  const cells = useMemo(() => getDaysInMonth(viewYear, viewMonth), [viewYear, viewMonth]);

  const lunarMap = useMemo(() => {
    if (!showLunar) return new Map<number, LunarInfo>();
    const map = new Map<number, LunarInfo>();
    cells.forEach((cell, idx) => {
      map.set(idx, getLunarInfo(cell.date));
    });
    return map;
  }, [viewYear, viewMonth, showLunar]);

  const goPrev = () => {
    if (viewMonth === 0) { setViewYear(viewYear - 1); setViewMonth(11); }
    else { setViewMonth(viewMonth - 1); }
  };

  const goNext = () => {
    if (viewMonth === 11) { setViewYear(viewYear + 1); setViewMonth(0); }
    else { setViewMonth(viewMonth + 1); }
  };

  return (
    <View className="calendar">
      <View className="calendar__header">
        <View className="calendar__title-area">
          <Text className="calendar__title-label">CALENDAR</Text>
          <Text className="calendar__title">{viewYear} 年 {viewMonth + 1} 月</Text>
        </View>
        <View className="calendar__nav">
          <View className="calendar__nav-btn" hoverClass="btn-hover" onClick={goPrev}>
            <Text className="calendar__nav-text">‹</Text>
          </View>
          <View className="calendar__nav-btn" hoverClass="btn-hover" onClick={goNext}>
            <Text className="calendar__nav-text">›</Text>
          </View>
        </View>
      </View>

      <View className="calendar__weekdays">
        {WEEKDAYS.map((w) => (
          <Text key={w} className="calendar__weekday">{w}</Text>
        ))}
      </View>

      <View className="calendar__grid">
        {cells.map(({ date, inMonth }, idx) => {
          const key = toDateKey(date);
          const isSelected = key === selectedDate;
          const isToday = key === todayStr;
          const stat = todoCountByDate[key];
          const hasTodo = stat && stat.total > 0;
          const allDone = stat && stat.total > 0 && stat.done === stat.total;

          const lunarInfo = showLunar ? lunarMap.get(idx) : null;
          const lunarText = lunarInfo ? getLunarDisplay(lunarInfo) : "";

          return (
            <View
              key={idx}
              className={`calendar__cell ${isSelected ? "calendar__cell--selected" : ""} ${!inMonth ? "calendar__cell--other" : ""} ${isToday && !isSelected ? "calendar__cell--today" : ""}`}
              onClick={() => inMonth && onSelectDate(key)}
            >
              <Text className={`calendar__day ${isSelected ? "calendar__day--selected" : ""}`}>
                {date.getDate()}
              </Text>
              {showLunar && lunarInfo && (
                <Text className="calendar__lunar">{lunarText}</Text>
              )}
              {hasTodo && (
                <View className={`calendar__dot ${isSelected ? "calendar__dot--selected" : allDone ? "calendar__dot--done" : ""}`} />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
};

export default CalendarGrid;
