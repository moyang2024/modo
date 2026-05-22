# Miniprogram Core Interaction Animations

Replace the motion/react animations from modo-frontend with CSS equivalents in the modo-miniprogram, focusing on core interactions that make the app feel alive.

## Scope

Focus on four interaction areas: TodoItem check/delete, AddTodoSheet content stagger, button press feedback, and StatCard value change feedback.

## Approach: Pure CSS

All animations use CSS `@keyframes`, `transition`, and Taro's `hoverClass`. No JS-driven animation (avoids setData performance issues). Exit animations use CSS `max-height` + `opacity` transitions triggered by class toggling.

## Design

### 1. TodoItem — Check & Delete

**Check animation (checkbox):**
- Add `@keyframes checkBounce`: `scale(0.85) → scale(1.1) → scale(1)` over 0.35s with `cubic-bezier(0.34, 1.56, 0.64, 1)`
- Checkmark icon: existing `transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)` stays
- Add `.todo-item__check--checking` class that applies `checkBounce`, toggled for one animation cycle on tap

**Delete animation (exit):**
- Add `.todo-item--removing` class: `opacity: 0; max-height: 0; margin-bottom: 0; padding: 0; overflow: hidden`
- Transition: `all 0.25s ease` on `.todo-item-wrapper`
- In index.tsx, on delete: add `.todo-item--removing` class, wait 250ms via `setTimeout`, then remove from state array

**Add animation (enter):**
- Add `@keyframes slideInLeft`: `opacity: 0; translateX(-20px) → opacity: 1; translateX(0)` over 0.3s
- Add `.todo-enter` class applied to new items for one render cycle
- Track new item IDs in state to apply the class, clear after animation completes

### 2. AddTodoSheet — Content Stagger

Current sheet slide is good (`cubic-bezier(0.32, 0.72, 0, 1)`). Add stagger to inner content:

- Sheet title: `animation: fadeIn 0.3s 0.1s both`
- Input: `animation: fadeInUp 0.3s 0.15s both`
- Priority row: `animation: fadeIn 0.3s 0.2s both`
- Submit button: `animation: fadeInUp 0.3s 0.25s both`

Only apply when sheet is visible (`.sheet--visible` parent selector).

### 3. Button Press Feedback

Replace generic `btn-hover` with component-specific press states:

**FAB button (`.today__fab`):**
- Press: `scale(0.9)` + `box-shadow: 0 4px 16px rgba(249, 115, 22, 0.3)` (shadow shrinks)
- Release: spring back via `transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.25s ease`
- Custom `hoverClass="fab-hover"` with these properties

**Login button (`.login__btn`):**
- Press: `scale(0.95)` + deeper shadow
- Custom `hoverClass="login-btn-hover"`

**Priority pills (`.sheet__priority`):**
- Press: `scale(0.92)`
- Active pill: add `transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)` for spring-back on selection

### 4. StatCard — Value Change Bounce

When stat values change (todos fetched/updated):

- Add `@keyframes valueBounce`: `scale(1) → scale(1.15) → scale(1)` over 0.3s with `cubic-bezier(0.34, 1.56, 0.64, 1)`
- Apply to `.stat-card__value` via a `.stat-card__value--bounce` class
- In index.tsx, toggle bounce class when `done`/`remaining`/`urgent` counts change (use `useEffect` watching derived values)
- Remove class after animation ends (0.3s)

## New Keyframes to Add

Append to `src/styles/keyframes.scss`:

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

## Files Changed

| File | Change |
|---|---|
| `src/styles/keyframes.scss` | Add 3 new keyframes |
| `src/components/TodoItem/index.scss` | Add enter/removing/checking classes |
| `src/components/TodoItem/index.tsx` | Accept `entering`/`removing` props, apply classes |
| `src/components/AddTodoSheet/index.scss` | Add stagger animations inside `.sheet--visible` |
| `src/components/StatCard/index.scss` | Add bounce keyframe class |
| `src/pages/index/index.tsx` | Track entering/removing items, toggle stat bounce, custom hover classes for FAB |
| `src/pages/login/index.scss` | Add custom `login-btn-hover` class |
| `src/app.scss` | Keep generic `btn-hover` for backward compat, add `fab-hover` |

## Out of Scope

- Page transitions between tabs
- Calendar month switch animation
- Animated counters (requires JS, not worth the complexity)
- Loading spinners / skeleton screens
- Exit animations for page navigation
