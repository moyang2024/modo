import { View, Text } from "@tarojs/components";
import { FC, useState, useCallback } from "react";
import Taro, { useDidShow } from "@tarojs/taro";
import { api, TodoResponse } from "../../services/api";
import { formatDate, getGreeting, todayKey } from "../../utils/date";
import { getUser } from "../../store/auth";
import StatCard from "../../components/StatCard";
import GlassCard from "../../components/GlassCard";
import TodoItem from "../../components/TodoItem";
import AddTodoSheet from "../../components/AddTodoSheet";
import "./index.scss";

const TodayView: FC = () => {
  const [todos, setTodos] = useState<TodoResponse[]>([]);
  const [showAdd, setShowAdd] = useState(false);

  const fetchTodos = useCallback(async () => {
    try {
      const cached = Taro.getStorageSync("modo_todos");
      if (cached) {
        try { setTodos(Object.values(JSON.parse(cached)).flat()); } catch {}
      }

      const data = await api.getTodos({ date: todayKey() });
      const list = Object.values(data).flat();
      setTodos(list);
      Taro.setStorageSync("modo_todos", JSON.stringify(data));
    } catch {}
  }, []);

  useDidShow(() => { fetchTodos(); });

  const done = todos.filter((t) => t.done).length;
  const urgent = todos.filter((t) => t.priority === "high" && !t.done).length;
  const remaining = todos.length - done;

  const user = getUser();
  const greeting = user ? `${getGreeting()}，${user.name}` : getGreeting();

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
      id: tempId,
      text,
      done: false,
      priority,
      date: todayKey(),
      reminder_time: null,
    };
    setTodos((prev) => [newTodo, ...prev]);
    try {
      const created = await api.createTodo({ text, priority, date: todayKey() });
      setTodos((prev) => prev.map((t) => (t.id === tempId ? created : t)));
    } catch {
      setTodos((prev) => prev.filter((t) => t.id !== tempId));
      Taro.showToast({ title: "添加失败", icon: "none" });
    }
  }, []);

  return (
    <View className="today">
      <View className="today__header">
        <Text className="today__greeting">{greeting}</Text>
        <Text className="today__date">{formatDate(new Date())}</Text>
      </View>

      <View className="today__stats">
        <StatCard label="待完成" value={remaining} gradient="remaining" />
        <StatCard label="已完成" value={done} gradient="done" />
        <StatCard label="紧急项" value={urgent} gradient="urgent" />
      </View>

      <GlassCard>
        <View className="today__list-header">
          <Text className="today__list-title">TODAY'S PLAN</Text>
          <Text className="today__list-count">
            共 {todos.length} 项 · 已完成 {done} 项
          </Text>
        </View>

        {todos.length === 0 ? (
          <View className="today__empty">
            <Text className="today__empty-icon">🍊</Text>
            <Text className="today__empty-text">今天还没有待办，先给自己泡杯茶吧</Text>
          </View>
        ) : (
          <View className="today__list">
            {todos.map((todo) => (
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

      <View className="today__fab" onClick={() => setShowAdd(true)}>
        <Text className="today__fab-text">+</Text>
      </View>

      <AddTodoSheet
        visible={showAdd}
        onClose={() => setShowAdd(false)}
        onSubmit={handleAdd}
      />
    </View>
  );
};

export default TodayView;
