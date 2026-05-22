import { View, Text, Input } from "@tarojs/components";
import { FC, useState, useCallback } from "react";
import "./index.scss";

interface TodoItemProps {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  checking?: boolean;
  entering?: boolean;
  removing?: boolean;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, text: string) => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "#fbbf24",
  mid: "#fb923c",
  high: "#f87171",
};

const TodoItem: FC<TodoItemProps> = ({ id, text, done, priority, checking, entering, removing, onToggle, onDelete, onUpdate }) => {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(text);
  const [swipeX, setSwipeX] = useState(0);
  const [touchStartX, setTouchStartX] = useState(0);

  const handleTouchStart = useCallback((e: any) => {
    setTouchStartX(e.touches[0].clientX);
  }, []);

  const handleTouchMove = useCallback((e: any) => {
    const diff = e.touches[0].clientX - touchStartX;
    if (diff < 0) {
      setSwipeX(Math.max(diff, -150));
    }
  }, [touchStartX]);

  const handleTouchEnd = useCallback(() => {
    if (swipeX < -80) {
      setSwipeX(-150);
    } else {
      setSwipeX(0);
    }
  }, [swipeX]);

  const handleSubmitEdit = useCallback(() => {
    if (editText.trim()) {
      onUpdate(id, editText.trim());
    }
    setEditing(false);
  }, [id, editText, onUpdate]);

  return (
    <View className={`todo-item-wrapper ${entering ? "todo-item-wrapper--entering" : ""} ${removing ? "todo-item-wrapper--removing" : ""}`}>
      <View
        className={`todo-item ${done ? "todo-item--done" : ""}`}
        style={{ transform: `translateX(${swipeX}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <View
          className={`todo-item__check ${done ? "todo-item__check--checked" : ""} ${checking ? "todo-item__check--checking" : ""}`}
          hoverClass="btn-hover"
          onClick={() => onToggle(id)}
        >
          {done && <Text className="todo-item__check-mark">✓</Text>}
        </View>

        <View
          className="todo-item__priority"
          style={{ background: `linear-gradient(to bottom, ${PRIORITY_COLORS[priority]}, ${PRIORITY_COLORS[priority]}88)` }}
        />

        {editing ? (
          <Input
            className="todo-item__input"
            value={editText}
            focus
            onInput={(e) => setEditText(e.detail.value)}
            onBlur={handleSubmitEdit}
            onConfirm={handleSubmitEdit}
          />
        ) : (
          <Text
            className={`todo-item__text ${done ? "todo-item__text--done" : ""}`}
            onLongPress={() => { setEditing(true); setEditText(text); }}
          >
            {text}
          </Text>
        )}
      </View>

      {swipeX < -50 && (
        <View className="todo-item__delete" hoverClass="btn-hover" onClick={() => onDelete(id)}>
          <Text className="todo-item__delete-text">删除</Text>
        </View>
      )}
    </View>
  );
};

export default TodoItem;
