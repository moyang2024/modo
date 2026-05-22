# Miniprogram Core Interaction Animations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add CSS animations for core interactions (TodoItem check/delete/enter, Sheet stagger, button press, StatCard bounce) to the miniprogram, matching the frontend's motion feel.

**Architecture:** Pure CSS — `@keyframes`, `transition`, and Taro's `hoverClass`. No JS animation runtime. Enter/remove animations use CSS classes toggled by the parent component.

**Tech Stack:** Taro 4 + React 18 + Sass (existing stack, no new dependencies)

---

## File Structure

| File | Responsibility |
|---|---|
| `src/styles/keyframes.scss` | Shared keyframe definitions (add 3 new) |
| `src/components/TodoItem/index.scss` | Enter/removing/checking CSS classes |
| `src/components/TodoItem/index.tsx` | Accept `entering`/`removing` props, apply CSS classes |
| `src/components/AddTodoSheet/index.scss` | Stagger animations under `.sheet--visible` |
| `src/components/StatCard/index.tsx` | Accept `bounce` prop, apply bounce class |
| `src/components/StatCard/index.scss` | Bounce animation class |
| `src/pages/index/index.tsx` | Track entering/removing IDs, stat bounce state, custom hoverClass for FAB |
| `src/pages/login/index.tsx` | Switch to custom `login-btn-hover` |
| `src/pages/login/index.scss` | Add `login-btn-hover` class |

---

### Task 1: Add New Keyframes

**Files:**
- Modify: `modo-miniprogram/src/styles/keyframes.scss`

- [ ] **Step 1: Append three new keyframes to keyframes.scss**

Add after the existing `scaleIn` keyframe:

```scss
@keyframes checkBounce {
  0% { transform: scale(0.85); }
  50% { transform: scale(1.1); }
  100% { transform: scale(1); }
}

@keyframes slideInLeft {
  from { opacity: 0; transform: translateX(-20px); }
  to { opacity: 1; transform: translateX(0); }
}

@keyframes valueBounce {
  0% { transform: scale(1); }
  50% { transform: scale(1.15); }
  100% { transform: scale(1); }
}
```

- [ ] **Step 2: Build to verify no Sass errors**

Run: `cd modo-miniprogram && pnpm build:weapp 2>&1 | tail -5`
Expected: `Compiled successfully`

- [ ] **Step 3: Commit**

```bash
git add modo-miniprogram/src/styles/keyframes.scss
git commit -m "feat(miniprogram): add checkBounce, slideInLeft, valueBounce keyframes"
```

---

### Task 2: TodoItem Check Bounce Animation

**Files:**
- Modify: `modo-miniprogram/src/components/TodoItem/index.scss`
- Modify: `modo-miniprogram/src/components/TodoItem/index.tsx`

- [ ] **Step 1: Add `.todo-item__check--checking` class to TodoItem SCSS**

In `src/components/TodoItem/index.scss`, inside the `&__check` block, add after `&--checked`:

```scss
    &--checking {
      animation: checkBounce 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
```

The full `&__check` block becomes:

```scss
  &__check {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 3px solid #fb923c;
    background: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-right: 20px;
    transition: background 0.25s, border-color 0.25s, transform 0.15s;

    &--checked {
      background: linear-gradient(135deg, #fb923c, #fbbf24);
      border-color: transparent;
      transform: scale(1.05);
    }

    &--checking {
      animation: checkBounce 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
  }
```

- [ ] **Step 2: Add `checking` prop and toggle logic to TodoItem TSX**

Replace the TodoItem interface and component in `src/components/TodoItem/index.tsx`:

Add `checking?: boolean` to the interface:

```tsx
interface TodoItemProps {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "mid" | "high";
  checking?: boolean;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, text: string) => void;
}
```

Update destructuring to include `checking`:

```tsx
const TodoItem: FC<TodoItemProps> = ({ id, text, done, priority, checking, onToggle, onDelete, onUpdate }) => {
```

Update the checkbox className to include checking state:

```tsx
        <View
          className={`todo-item__check ${done ? "todo-item__check--checked" : ""} ${checking ? "todo-item__check--checking" : ""}`}
          hoverClass="btn-hover"
          onClick={() => onToggle(id)}
        >
```

- [ ] **Step 3: Build to verify**

Run: `cd modo-miniprogram && pnpm build:weapp 2>&1 | tail -5`
Expected: `Compiled successfully`

- [ ] **Step 4: Commit**

```bash
git add modo-miniprogram/src/components/TodoItem/index.scss modo-miniprogram/src/components/TodoItem/index.tsx
git commit -m "feat(miniprogram): add check bounce animation to TodoItem"
```

---

### Task 3: TodoItem Delete & Enter Animations

**Files:**
- Modify: `modo-miniprogram/src/components/TodoItem/index.scss`
- Modify: `modo-miniprogram/src/components/TodoItem/index.tsx`

- [ ] **Step 1: Add enter/removing CSS classes to TodoItem SCSS**

Add `@import` at top of file (if not already present):

```scss
@import "../../styles/keyframes";
```

Add two new modifier classes to `.todo-item-wrapper`:

```scss
.todo-item-wrapper {
  position: relative;
  margin-bottom: 16px;
  overflow: hidden;
  border-radius: 32px;
  max-height: 120px;
  transition: max-height 0.25s ease, margin-bottom 0.25s ease, opacity 0.25s ease;

  &--removing {
    max-height: 0 !important;
    margin-bottom: 0;
    opacity: 0;
  }

  &--entering {
    animation: slideInLeft 0.3s both;
  }
}
```

- [ ] **Step 2: Add `entering`/`removing` props to TodoItem TSX**

Update interface:

```tsx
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
```

Update destructuring:

```tsx
const TodoItem: FC<TodoItemProps> = ({ id, text, done, priority, checking, entering, removing, onToggle, onDelete, onUpdate }) => {
```

Update the wrapper className:

```tsx
    <View className={`todo-item-wrapper ${entering ? "todo-item-wrapper--entering" : ""} ${removing ? "todo-item-wrapper--removing" : ""}`}>
```

- [ ] **Step 3: Build and commit**

Run: `cd modo-miniprogram && pnpm build:weapp 2>&1 | tail -5`

```bash
git add modo-miniprogram/src/components/TodoItem/index.scss modo-miniprogram/src/components/TodoItem/index.tsx
git commit -m "feat(miniprogram): add enter and remove animations to TodoItem"
```

---

### Task 4: Wire Up TodoItem Animations in TodayView

**Files:**
- Modify: `modo-miniprogram/src/pages/index/index.tsx`

This is the main integration task. The parent page tracks which items are entering or being removed and passes those as props.

- [ ] **Step 1: Add animation tracking state and update handlers**

At the top of TodayView, add state for tracking animation states:

```tsx
import { View, Text } from "@tarojs/components";
import { FC, useState, useCallback, useEffect, useRef } from "react";
```

Inside the component, add after existing state:

```tsx
  const [enteringIds, setEnteringIds] = useState<Set<string>>(new Set());
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const prevDoneRef = useRef(done);
```

Add `useEffect` for checking bounce cleanup:

```tsx
  useEffect(() => {
    if (checkingId) {
      const timer = setTimeout(() => setCheckingId(null), 350);
      return () => clearTimeout(timer);
    }
  }, [checkingId]);
```

Replace `handleToggle` with bounce-aware version:

```tsx
  const handleToggle = useCallback(async (id: string) => {
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;
    const newDone = !todo.done;
    setCheckingId(id);
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, done: newDone } : t)));
    try {
      await api.updateTodo(id, { done: newDone });
    } catch {
      setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, done: todo.done } : t)));
      Taro.showToast({ title: "操作失败", icon: "none" });
    }
  }, [todos]);
```

Replace `handleDelete` with remove-animation version:

```tsx
  const handleDelete = useCallback(async (id: string) => {
    setRemovingIds((prev) => new Set(prev).add(id));
    await new Promise((r) => setTimeout(r, 250));
    const prev = todos;
    setTodos((p) => p.filter((t) => t.id !== id));
    setRemovingIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    try {
      await api.deleteTodo(id);
    } catch {
      setTodos(prev);
      Taro.showToast({ title: "删除失败", icon: "none" });
    }
  }, [todos]);
```

Replace `handleAdd` with enter-animation version:

```tsx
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
    setEnteringIds((prev) => new Set(prev).add(tempId));
    setTodos((prev) => [newTodo, ...prev]);
    setTimeout(() => {
      setEnteringIds((prev) => {
        const next = new Set(prev);
        next.delete(tempId);
        return next;
      });
    }, 300);
    try {
      const created = await api.createTodo({ text, priority, date: todayKey() });
      setTodos((prev) => prev.map((t) => (t.id === tempId ? created : t)));
    } catch {
      setTodos((prev) => prev.filter((t) => t.id !== tempId));
      Taro.showToast({ title: "添加失败", icon: "none" });
    }
  }, []);
```

- [ ] **Step 2: Update TodoItem render to pass animation props**

Replace the TodoItem map:

```tsx
          <View className="today__list">
            {todos.map((todo) => (
              <TodoItem
                key={todo.id}
                id={todo.id}
                text={todo.text}
                done={todo.done}
                priority={todo.priority}
                checking={checkingId === todo.id}
                entering={enteringIds.has(todo.id)}
                removing={removingIds.has(todo.id)}
                onToggle={handleToggle}
                onDelete={handleDelete}
                onUpdate={handleUpdate}
              />
            ))}
          </View>
```

- [ ] **Step 3: Build and commit**

Run: `cd modo-miniprogram && pnpm build:weapp 2>&1 | tail -5`

```bash
git add modo-miniprogram/src/pages/index/index.tsx
git commit -m "feat(miniprogram): wire up enter/remove/check animations in TodayView"
```

---

### Task 5: StatCard Value Bounce

**Files:**
- Modify: `modo-miniprogram/src/components/StatCard/index.scss`
- Modify: `modo-miniprogram/src/components/StatCard/index.tsx`
- Modify: `modo-miniprogram/src/pages/index/index.tsx`

- [ ] **Step 1: Add bounce class to StatCard SCSS**

Add import and bounce class to `src/components/StatCard/index.scss`:

```scss
@import "../../styles/keyframes";

.stat-card {
  // ... existing styles ...

  &__value {
    // ... existing styles ...
    transition: transform 0.15s ease;

    &--bounce {
      animation: valueBounce 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
  }
}
```

The full `&__value` block becomes:

```scss
  &__value {
    font-size: 48px;
    font-weight: 700;
    background: linear-gradient(to right, #ea580c, #f59e0b);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin-top: 4px;
    transition: transform 0.15s ease;

    &--bounce {
      animation: valueBounce 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
  }
```

- [ ] **Step 2: Add `bounce` prop to StatCard TSX**

```tsx
import { View, Text } from "@tarojs/components";
import { FC } from "react";
import GlassCard from "../GlassCard";
import "./index.scss";

interface StatCardProps {
  label: string;
  value: number;
  gradient: string;
  bounce?: boolean;
}

const StatCard: FC<StatCardProps> = ({ label, value, gradient, bounce }) => {
  return (
    <GlassCard className="stat-card">
      <View className={`stat-card__icon stat-card__icon--${gradient}`}>
        <View className={`stat-card__icon-dot stat-card__icon-dot--${gradient}`} />
      </View>
      <Text className="stat-card__label">{label}</Text>
      <Text className={`stat-card__value ${bounce ? "stat-card__value--bounce" : ""}`}>{value}</Text>
    </GlassCard>
  );
};

export default StatCard;
```

- [ ] **Step 3: Add stat bounce effect in TodayView**

Add import for `useEffect` (already done in Task 4) and `useRef`. Add bounce tracking state:

```tsx
  const [statBounce, setStatBounce] = useState(false);
  const prevStatsRef = useRef({ done: 0, remaining: 0, urgent: 0 });
```

Add useEffect to trigger bounce when stats change:

```tsx
  useEffect(() => {
    const prev = prevStatsRef.current;
    if (prev.done !== done || prev.remaining !== remaining || prev.urgent !== urgent) {
      prevStatsRef.current = { done, remaining, urgent };
      if (prev.done !== 0 || prev.remaining !== 0 || prev.urgent !== 0) {
        setStatBounce(true);
        const timer = setTimeout(() => setStatBounce(false), 300);
        return () => clearTimeout(timer);
      }
    }
  }, [done, remaining, urgent]);
```

Update StatCard render to pass bounce:

```tsx
      <View className="today__stats">
        <StatCard label="待完成" value={remaining} gradient="remaining" bounce={statBounce} />
        <StatCard label="已完成" value={done} gradient="done" bounce={statBounce} />
        <StatCard label="紧急项" value={urgent} gradient="urgent" bounce={statBounce} />
      </View>
```

- [ ] **Step 4: Build and commit**

Run: `cd modo-miniprogram && pnpm build:weapp 2>&1 | tail -5`

```bash
git add modo-miniprogram/src/components/StatCard/index.scss modo-miniprogram/src/components/StatCard/index.tsx modo-miniprogram/src/pages/index/index.tsx
git commit -m "feat(miniprogram): add value bounce animation to StatCard"
```

---

### Task 6: AddTodoSheet Content Stagger

**Files:**
- Modify: `modo-miniprogram/src/components/AddTodoSheet/index.scss`

- [ ] **Step 1: Add stagger animations inside `.sheet--visible`**

Add import at top of `src/components/AddTodoSheet/index.scss`:

```scss
@import "../../styles/keyframes";
```

Add stagger rules inside the `&--visible` block of `.sheet`:

```scss
  &--visible {
    transform: translateY(0);

    .sheet__title {
      animation: fadeIn 0.3s 0.1s both;
    }

    .sheet__input {
      animation: fadeInUp 0.3s 0.15s both;
    }

    .sheet__priorities {
      animation: fadeIn 0.3s 0.2s both;
    }

    .sheet__submit {
      animation: fadeInUp 0.3s 0.25s both;
    }
  }
```

The full `.sheet` block becomes:

```scss
.sheet {
  width: 100%;
  background: #fff;
  border-radius: 40px 40px 0 0;
  padding: 40px;
  box-sizing: border-box;
  transform: translateY(100%);
  transition: transform 0.3s cubic-bezier(0.32, 0.72, 0, 1);

  &--visible {
    transform: translateY(0);

    .sheet__title {
      animation: fadeIn 0.3s 0.1s both;
    }

    .sheet__input {
      animation: fadeInUp 0.3s 0.15s both;
    }

    .sheet__priorities {
      animation: fadeIn 0.3s 0.2s both;
    }

    .sheet__submit {
      animation: fadeInUp 0.3s 0.25s both;
    }
  }

  // ... rest of &__* children unchanged
}
```

- [ ] **Step 2: Build and commit**

Run: `cd modo-miniprogram && pnpm build:weapp 2>&1 | tail -5`

```bash
git add modo-miniprogram/src/components/AddTodoSheet/index.scss
git commit -m "feat(miniprogram): add content stagger to AddTodoSheet"
```

---

### Task 7: Button Press Feedback

**Files:**
- Modify: `modo-miniprogram/src/pages/index/index.scss`
- Modify: `modo-miniprogram/src/pages/index/index.tsx`
- Modify: `modo-miniprogram/src/pages/login/index.scss`
- Modify: `modo-miniprogram/src/pages/login/index.tsx`
- Modify: `modo-miniprogram/src/components/AddTodoSheet/index.scss`

- [ ] **Step 1: Add FAB-specific hover class**

In `src/pages/index/index.scss`, add after the existing `.today__fab` block:

```scss
.fab-hover {
  transform: scale(0.9) !important;
  box-shadow: 0 4px 16px rgba(249, 115, 22, 0.3) !important;
}
```

Also update `.today__fab` transition to use spring curve:

```scss
  &__fab {
    // ... existing styles ...
    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.25s ease;
    // ... rest unchanged
  }
```

In `src/pages/index/index.tsx`, update the FAB hoverClass:

```tsx
      <View className="today__fab" hoverClass="fab-hover" onClick={() => setShowAdd(true)}>
```

- [ ] **Step 2: Add login button hover class**

In `src/pages/login/index.scss`, add:

```scss
.login-btn-hover {
  transform: scale(0.95) !important;
  box-shadow: 0 6px 20px rgba(249, 115, 22, 0.45) !important;
}
```

In `src/pages/login/index.tsx`, update the button hoverClass. Find the `<View` with `className={`login__btn` and change its `hoverClass` from `"btn-hover"` to `"login-btn-hover"`:

```tsx
        <View
          className={`login__btn ${loading ? "login__btn--loading" : ""}`}
          hoverClass="login-btn-hover"
          onClick={handleLogin}
        >
```

- [ ] **Step 3: Add priority pill spring-back transition**

In `src/components/AddTodoSheet/index.scss`, update `.sheet__priority--active` to include spring-back:

```scss
    &--active {
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      transition: background 0.2s, transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s;
    }
```

- [ ] **Step 4: Build and commit**

Run: `cd modo-miniprogram && pnpm build:weapp 2>&1 | tail -5`

```bash
git add modo-miniprogram/src/pages/index/index.scss modo-miniprogram/src/pages/index/index.tsx modo-miniprogram/src/pages/login/index.scss modo-miniprogram/src/pages/login/index.tsx modo-miniprogram/src/components/AddTodoSheet/index.scss
git commit -m "feat(miniprogram): add component-specific button press feedback"
```

---

### Task 8: Final Build & Verify

- [ ] **Step 1: Clean build**

Run: `cd modo-miniprogram && rm -rf dist && pnpm build:weapp 2>&1 | tail -10`
Expected: `Compiled successfully`

- [ ] **Step 2: Verify dist output has animation-related CSS**

Run: `grep -c "checkBounce\|slideInLeft\|valueBounce" dist/pages/index/index.wxss dist/common.wxss dist/pages/login/index.wxss`
Expected: At least 1 match per animation name across the output files

- [ ] **Step 3: Manual verification checklist in WeChat DevTools**

Clear cache (工具 → 清缓存 → 全部清除), then check:

- [ ] TodoItem: tap checkbox → visible bounce on the circle
- [ ] TodoItem: add new todo → slides in from left
- [ ] TodoItem: swipe + delete → item collapses smoothly
- [ ] StatCard: after todos load → numbers bounce briefly
- [ ] FAB button: press → shrinks to 0.9 with shadow change, springs back
- [ ] AddTodoSheet: open → title/input/priorities/submit stagger in
- [ ] Login button: press → shrinks with deeper shadow

- [ ] **Step 4: Final commit if any fixups needed**
