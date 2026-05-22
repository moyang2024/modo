import { View, Text, Textarea } from "@tarojs/components";
import { FC, useState, useCallback } from "react";
import "./index.scss";

interface AddTodoSheetProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (text: string, priority: "low" | "mid" | "high") => void;
}

const PRIORITIES: { key: "low" | "mid" | "high"; label: string; color: string }[] = [
  { key: "low", label: "悠闲", color: "#fbbf24" },
  { key: "mid", label: "常规", color: "#fb923c" },
  { key: "high", label: "紧急", color: "#f87171" },
];

const AddTodoSheet: FC<AddTodoSheetProps> = ({ visible, onClose, onSubmit }) => {
  const [text, setText] = useState("");
  const [priority, setPriority] = useState<"low" | "mid" | "high">("mid");

  const handleSubmit = useCallback(() => {
    if (!text.trim()) return;
    onSubmit(text.trim(), priority);
    setText("");
    setPriority("mid");
    onClose();
  }, [text, priority, onSubmit, onClose]);

  return (
    <View
      className={`sheet-overlay ${visible ? "sheet-overlay--visible" : ""}`}
      onClick={onClose}
    >
      <View className={`sheet ${visible ? "sheet--visible" : ""}`} onClick={(e) => e.stopPropagation()}>
        <Text className="sheet__title">添加待办</Text>

        <Textarea
          className="sheet__input"
          value={text}
          onInput={(e) => setText(e.detail.value)}
          placeholder="今天要做点什么呢..."
          maxlength={200}
          autoFocus={visible}
        />

        <View className="sheet__priorities">
          {PRIORITIES.map((p) => (
            <View
              key={p.key}
              className={`sheet__priority ${priority === p.key ? "sheet__priority--active" : ""}`}
              hoverClass="btn-hover"
              style={priority === p.key ? { background: p.color } : {}}
              onClick={() => setPriority(p.key)}
            >
              <Text style={{ color: priority === p.key ? "#fff" : "#78716c" }}>{p.label}</Text>
            </View>
          ))}
        </View>

        <View className="sheet__submit" hoverClass="btn-hover" onClick={handleSubmit}>
          <Text className="sheet__submit-text">添加</Text>
        </View>
      </View>
    </View>
  );
};

export default AddTodoSheet;
