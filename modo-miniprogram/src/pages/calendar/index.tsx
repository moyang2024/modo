import { View, Text } from "@tarojs/components";
import { FC, useState, useCallback, useMemo } from "react";
import Taro, { useDidShow } from "@tarojs/taro";
import { api, TodoResponse } from "../../services/api";
import { toDateKey, todayKey, getMonthRange } from "../../utils/date";
import GlassCard from "../../components/GlassCard";
import CalendarGrid from "../../components/CalendarGrid";
import TodoItem from "../../components/TodoItem";
import AddTodoSheet from "../../components/AddTodoSheet";
import "./index.scss";

const CalendarView: FC = () => {
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [todos, setTodos] = useState<TodoResponse[]>([]);
  const [showLunar, setShowLunar] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const fetchMonth = useCallback(async (y: number, m: number) => {
    try {
      const { from, to } = getMonthRange(y, m);
      const data = await api.getTodos({ from, to });
      const list = Object.values(data).flat();
      setTodos(list);
    } catch {}
  }, []);

  useDidShow(() => { fetchMonth(year, month); });

  const todoCountByDate = useMemo(() => {
    const map: Record<string, { total: number; done: number }> = {};
    todos.forEach((t) => {
      if (!map[t.date]) map[t.date] = { total: 0, done: 0 };
      map[t.date].total++;
      if (t.done) map[t.date].done++;
    });
    return map;
  }, [todos]);

  const selectedTodos = useMemo(
    () => todos.filter((t) => t.date === selectedDate),
    [todos, selectedDate]
  );

  const handleToggle = useCallback(async (id: string) => {
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;
    const newDone = !todo.done;
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, done: newDone } : t)));
    try {
      await api.updateTodo(id, { done: newDone });
    } catch {
      setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, done: todo.done } : t)));
      Taro.showToast({ title: "操作失败", icon: "none" });
    }
  }, [todos]);

  const handleDelete = useCallback(async (id: string) => {
    const prev = todos;
    setTodos((p) => p.filter((t) => t.id !== id));
    try {
      await api.deleteTodo(id);
    } catch {
      setTodos(prev);
      Taro.showToast({ title: "删除失败", icon: "none" });
    }
  }, [todos]);

  const handleUpdate = useCallback(async (id: string, text: string) => {
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, text } : t)));
    try {
      await api.updateTodo(id, { text });
    } catch {
      setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, text: todo.text } : t)));
      Taro.showToast({ title: "修改失败", icon: "none" });
    }
  }, [todos]);

  const handleAdd = useCallback(async (text: string, priority: "low" | "mid" | "high") => {
    const tempId = `temp-${Date.now()}`;
    const newTodo: TodoResponse = {
      id: tempId, text, done: false, priority, date: selectedDate, reminder_time: null,
    };
    setTodos((prev) => [newTodo, ...prev]);
    try {
      const created = await api.createTodo({ text, priority, date: selectedDate });
      setTodos((prev) => prev.map((t) => (t.id === tempId ? created : t)));
    } catch {
      setTodos((prev) => prev.filter((t) => t.id !== tempId));
      Taro.showToast({ title: "添加失败", icon: "none" });
    }
  }, [selectedDate]);

  return (
    <View className="calendar-page">
      <GlassCard>
        <CalendarGrid
          selectedDate={selectedDate}
          todoCountByDate={todoCountByDate}
          onSelectDate={setSelectedDate}
          showLunar={showLunar}
        />
        <View className="calendar-page__lunar-toggle" onClick={() => setShowLunar(!showLunar)}>
          <Text className={`calendar-page__lunar-text ${showLunar ? "calendar-page__lunar-text--active" : ""}`}>
            农历/节假日
          </Text>
        </View>
      </GlassCard>

      <GlassCard className="calendar-page__todo-section">
        <Text className="calendar-page__todo-date">{selectedDate}</Text>
        {selectedTodos.length === 0 ? (
          <View className="calendar-page__empty">
            <Text className="calendar-page__empty-text">这天没有待办</Text>
          </View>
        ) : (
          <View className="calendar-page__list">
            {selectedTodos.map((todo) => (
              <TodoItem
                key={todo.id}
                id={todo.id}
                text={todo.text}
                done={todo.done}
                priority={todo.priority}
                onToggle={handleToggle}
                onDelete={handleDelete}
                onUpdate={handleUpdate}
              />
            ))}
          </View>
        )}
      </GlassCard>

      <View className="calendar-page__fab" hoverClass="fab-hover" onClick={() => setShowAdd(true)}>
        <Text className="calendar-page__fab-text">+</Text>
      </View>

      <AddTodoSheet
        visible={showAdd}
        onClose={() => setShowAdd(false)}
        onSubmit={handleAdd}
      />
    </View>
  );
};

export default CalendarView;
