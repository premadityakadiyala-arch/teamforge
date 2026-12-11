# TeamForge Frontend Redesign — Design Plan

## Subject & Brief
A multi-agent AI software team that turns plain-language project ideas into working web applications. The UI should feel like watching a team of specialist AI agents collaborate in real time — premium, dark-first, sharp, and alive (Linear, Vercel, Raycast spirit).

---

## 1. Color System (CSS Variables / Tailwind Tokens)

### Base Palette (Dark-First, Light Mode Mirrored)

| Token | Dark | Light | Usage |
|-------|------|-------|-------|
| `--bg` | `#0a0a0b` | `#fafafa` | Page background |
| `--bg-elevated` | `#111113` | `#ffffff` | Cards, panels |
| `--bg-hover` | `#1a1a1d` | `#f4f4f5` | Hover states |
| `--border` | `#27272a` | `#e4e4e7` | Borders, dividers |
| `--border-strong` | `#3f3f46` | `#d4d4d8` | Focus rings, active borders |
| `--fg` | `#fafafa` | `#18181b` | Primary text |
| `--fg-muted` | `#a1a1aa` | `#71717a` | Secondary text |
| `--fg-subtle` | `#71717a` | `#a1a1aa` | Placeholders, hints |

### Brand Gradient
```
--brand-from: #8b5cf6  (violet-500)
--brand-to:   #06b6d4  (cyan-500)
--brand-gradient: linear-gradient(135deg, var(--brand-from), var(--brand-to))
```

### Agent Colors (Semantic — never hardcoded in components)

| Agent | Token | Hex | Glow |
|-------|-------|-----|------|
| Orchestrator | `--agent-orchestrator` | `#64748b` (slate-500) | `0 0 12px rgba(100,116,139,0.4)` |
| Product Manager | `--agent-pm` | `#8b5cf6` (violet-500) | `0 0 12px rgba(139,92,246,0.4)` |
| Architect | `--agent-architect` | `#3b82f6` (blue-500) | `0 0 12px rgba(59,130,246,0.4)` |
| Developer | `--agent-developer` | `#10b981` (emerald-500) | `0 0 12px rgba(16,185,129,0.4)` |
| Reviewer | `--agent-reviewer` | `#f59e0b` (amber-500) | `0 0 12px rgba(245,158,11,0.4)` |

### Risk Colors
| Level | Token | Hex | Usage |
|-------|-------|-----|-------|
| Low | `--risk-low` | `#10b981` | Success, ready |
| Medium | `--risk-medium` | `#f59e0b` | Warning, needs review |
| High | `--risk-high` | `#ef4444` | Danger, requires approval |

### Glass/Overlay
```
--glass-bg: rgba(17, 17, 19, 0.8)
--glass-border: rgba(39, 39, 42, 0.5)
--glass-blur: blur(20px)
```

---

## 2. Typography

| Role | Font | Scale |
|------|------|-------|
| UI / Headings / Body | Inter (variable) | Tight, clean |
| Code / Logs / Tool Calls | JetBrains Mono (variable) | Monospace, tight |

### Type Scale (CSS clamp for fluid scaling)

```css
--text-xs:    0.7rem;    /* 11.2px */
--text-sm:    0.8125rem; /* 13px   */
--text-base:  0.9375rem; /* 15px   */
--text-lg:    1.0625rem; /* 17px   */
--text-xl:    1.25rem;   /* 20px   */
--text-2xl:   1.5rem;    /* 24px   */
--text-3xl:   1.875rem;  /* 30px   */
--text-4xl:   2.5rem;    /* 40px   */
```

- Headings: 600–700 weight, tight line-height (1.1–1.2)
- Body: 400 weight, 1.5 line-height
- Code: 400 weight, 1.4 line-height
- No ALL CAPS labels. No spaced em dashes. Sentence case throughout.

---

## 3. Layout System

### Spacing Tokens (4px base unit)
```css
--space-1: 4px
--space-2: 8px
--space-3: 12px
--space-4: 16px
--space-5: 20px
--space-6: 24px
--space-8: 32px
--space-10: 40px
--space-12: 48px
--space-16: 64px
```

### Border Radius
```css
--radius-sm: 6px
--radius-md: 10px
--radius-lg: 14px
--radius-xl: 18px
--radius-full: 9999px
```

### Shadows
```css
--shadow-sm: 0 1px 2px rgba(0,0,0,0.3)
--shadow-md: 0 4px 12px rgba(0,0,0,0.35)
--shadow-lg: 0 12px 32px rgba(0,0,0,0.4)
--shadow-glow: 0 0 24px rgba(139,92,246,0.15)  /* brand */
--shadow-agent: 0 0 16px var(--agent-glow)       /* per-agent */
```

### Container Widths
```css
--container-sm: 640px   /* Auth, modals */
--container-md: 960px   /* Plan, History */
--container-lg: 1280px  /* Live Run */
--container-xl: 1536px  /* Full width */
```

---

## 4. Component Library (Reusable Primitives)

### Core Components
| Component | Purpose | Key Props |
|-----------|---------|-----------|
| `AgentAvatar` | Colored circle with agent initial/icon | `agent`, `size`, `status` |
| `AgentBadge` | Pill with agent color, label, optional glow | `agent`, `glow?` |
| `StatusPill` | Semantic status with color + icon | `status` (pending\|running\|done\|failed) |
| `RiskBadge` | Semantic risk level | `level` (low\|medium\|high) |
| `TraceEvent` | Timeline card with agent color, type, collapsible tool call | `event`, `autoScroll?` |
| `ToolCallCard` | Collapsible panel: name, input, output, duration | `tool`, `collapsed?` |
| `FileTree` | Virtualized tree with syntax icons, inline actions | `files`, `onSelect` |
| `CodeViewer` | Monaco-style syntax highlight, copy button, line numbers | `code`, `language`, `filename` |
| `ApprovalModal` | Centered glass modal with risk badge, action details | `action`, `risk`, `onApprove`, `onReject` |
| `StatCard` | Metric display with label, value, trend | `label`, `value`, `trend?` |
| `EmptyState` | Illustration + headline + action button | `icon`, `title`, `description`, `action` |
| `Skeleton` | Shimmer placeholder for cards, lists, tables | `variant` (card\|table\|text) |

### Layout Components
| Component | Purpose |
|-----------|---------|
| `AppShell` | Persistent header + sidebar (if needed) + main content |
| `PageHeader` | Title, subtitle, breadcrumb, trailing actions |
| `Panel` | Glass card with optional header, divider, footer |
| `Tabs` | Underline or pill style, keyboard accessible |
| `SplitView` | Resizable panels with drag handle |

---

## 5. Page Layouts (ASCII Wireframes)

### 1. Landing / New Project (Home)
```
┌─────────────────────────────────────────────────────────────┐
│  [Logo] TeamForge                                    [Login]│
├─────────────────────────────────────────────────────────────┤
│                                                             │
│     ┌─────────────────────────────────────────────────┐    │
│     │  Describe it. Your AI team builds it.           │    │
│     │                                                 │    │
│     │  ┌─────────────────────────────────────────┐   │    │
│     │  │ "A task manager with projects, Kanban,  │   │    │
│     │  │  due dates, and drag-and-drop reordering"│  │    │
│     │  │  142/500 characters                       │   │    │
│     │  └─────────────────────────────────────────┘   │    │
│     │                                                 │    │
│     │  Examples: [Todo App] [Markdown Notes] [Habit] │    │
│     │            [Kanban Board] [Recipe Org] [Finance]│    │
│     │                                                 │    │
│     │  ┌─────────────────────────────────────────┐   │    │
│     │  │ [Start Building]  ← prominent, sticky   │   │    │
│     │  └─────────────────────────────────────────┘   │    │
│     └─────────────────────────────────────────────────┘    │
│                                                             │
│     ┌─────────────────────────────────────────────────┐    │
│     │  PM → Architect → Developer → Reviewer          │    │
│     │  [●]     [●]        [●]          [●]   ← animated │    │
│     └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

### 2. Auth (Login / Signup)
```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│     ┌─────────────────────────────────────────────────┐    │
│     │                    TeamForge                     │    │
│     │              Sign in to continue                │    │
│     │                                                 │    │
│     │  ┌─────────────────────────────────────────┐   │    │
│     │  │ Email                    [👤]           │   │    │
│     │  └─────────────────────────────────────────┘   │    │
│     │  ┌─────────────────────────────────────────┐   │    │
│     │  │ Password                 [👁] [👁‍🗨]      │   │    │
│     │  └─────────────────────────────────────────┘   │    │
│     │                                                 │    │
│     │  [Sign in]                      Forgot?        │    │
│     │                                                 │    │
│     │  No account? [Sign up]                        │    │
│     └─────────────────────────────────────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 3. Plan Approval
```
┌─────────────────────────────────────────────────────────────┐
│  [← Back]    Review & Approve Plan              [Approve]  │
├──────────────────────────────────┬─────────────────────────┤
│                                  │  Summary Panel          │
│  Requirements  [+Add]            │  ┌─────────────────┐   │
│  ┌────────────────────────────┐  │  │  12 Requirements │   │
│  │ ▸ User authentication      │  │  │  5 Features      │   │
│  │ ▸ Project CRUD             │  │  │  23 Tasks        │   │
│  │ ▸ Kanban board             │  │  └─────────────────┘   │
│  └────────────────────────────┘  │                         │
│                                  │  Agents will start      │
│  Features  [+Add]                │  after approval.        │
│  ┌────────────────────────────┐  │                         │
│  │ ▸ Auth System    [req-1]   │  │  Est. 3-5 min         │
│  │ ▸ Kanban Board   [req-2,3] │  │                         │
│  └────────────────────────────┘  │  [Approve & Start]     │
│                                  └─────────────────────────┘
│  Tasks  [+Add]                                           │
│  ┌────────────────────────────┐                          │
│  │ ▸ Setup auth routes        │                          │
│  │ ▸ Create Kanban component  │                          │
│  └────────────────────────────┘                          │
└─────────────────────────────────────────────────────────────┘
```

### 4. Live Run (Hero Page)
```
┌─────────────────────────────────────────────────────────────────────┐
│ TeamForge / run_cmx123...    [● Running]  Turn 7/15  Round 1/3  💰 │
│                                                           [Stop]    │
├───────────┬───────────────────────────────┬────────────────────────┤
│ Agents    │ Trace Timeline                │ Right Panel (Tabs)     │
│           │                               │ ┌───────────────────┐  │
│ ┌────────┐│ ┌─────────────────────────┐  │ │ Files  Review  Audit│  │
│ │🟣 PM   ││ │ 🟣 PM    10:23:45       │  │ ├───────────────────┤  │
│ │  done  ││ │ Planning completed      │  │ │ 📁 src/           │  │
│ ├────────┤│ │ ▼ show tool calls       │  │ │   📁 components/  │  │
│ │🔵 Arch ││ ├─────────────────────────┤  │ │   📁 hooks/       │  │
│ │  running││ │ 🔵 Arch  10:24:12     │  │ │   📄 App.tsx      │  │
│ │  ●●●   ││ │ Tool: write_file        │  │ │   📄 main.tsx     │  │
│ ├────────┤│ │ Input: {path:...}       │  │ └───────────────────┘  │
│ │🟢 Dev  ││ │ Output: {success:true}  │  │                        │
│ │ pending││ │ Duration: 1.2s          │  │                        │
│ ├────────┤│ ├─────────────────────────┤  │                        │
│ │🟡 Rev  ││ │ 🟢 Dev   10:25:33       │  │                        │
│ │ pending││ │ Tool: write_file × 3    │  │                        │
│ └────────┘│ └─────────────────────────┘  │                        │
│           │        [↓ Jump to Latest]   │                        │
└───────────┴───────────────────────────────┴────────────────────────┘
```

### 5. Final Output
```
┌─────────────────────────────────────────────────────────────┐
│ Project Complete                                            │
│ 14 files · 3 review rounds · 12 turns · 2m 34s    [Download]│
├──────────────────────────────────┬──────────────────────────┤
│ File Tree                        │ Code Viewer              │
│ ┌────────────────────────────┐   │ ┌────────────────────┐  │
│ │ 📁 src/                    │   │ │ App.tsx        ▼  │  │
│ │   📁 components/           │   │ │ 1 import...      │  │
│ │   📁 hooks/                │   │ │ 2                 │  │
│ │   📄 App.tsx         ●     │   │ │ 3 function App() │  │
│ │   📄 main.tsx              │   │ │ 4   return (     │  │
│ └────────────────────────────┘   │ │ ...              │  │
│                                  │ │ 142 }            │  │
│                                  │ │                  │  │
│                                  │ │ [Copy] [Download]│  │
│                                  │ └────────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│ ⚠ What Still Needs Your Attention (2)                       │
│ ┌────────────────────────────────────────────────────────┐  │
│ │ 🔴 src/api/todos.ts:12  Error handling incomplete      │  │
│ │ 🟡 src/hooks/useTodos.ts:45  Stale closure in useEffect│  │
│ └────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 6. History
```
┌─────────────────────────────────────────────────────────────┐
│ History                              [Search] [Filter ▼]   │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ [●] Task Manager with Kanban     2h ago             │   │
│  │     12 turns · 2 rounds · COMPLETED                 │   │
│  │     [Open] [Rerun] [Delete]                         │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ [🟡] Markdown Notes App          1d ago             │   │
│  │     8 turns · 1 round · REVIEWING                   │   │
│  │     [Open] [Rerun] [Delete]                         │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ [🔴] Recipe Organizer            3d ago             │   │
│  │     15 turns · 3 rounds · FAILED                    │   │
│  │     [Open] [Rerun] [Delete]                         │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 6. Motion & Interaction

| Trigger | Animation | Duration |
|---------|-----------|----------|
| Page enter | Fade + slide up (staggered) | 300ms |
| Trace event arrive | Slide in from right + fade | 200ms |
| Tool call expand | Height accordion + fade | 150ms |
| Agent status change | Pulse glow (running), fade (done) | 400ms |
| Modal open | Scale (0.95→1) + fade backdrop | 200ms |
| Tab switch | Cross-fade | 150ms |
| Hover cards | Translate Y -2px + shadow | 150ms |
| Button press | Scale 0.98 | 100ms |

**Respect `prefers-reduced-motion`** — disable all non-essential animations.

---

## 7. Accessibility Checklist

- [ ] All interactive elements: visible focus ring (`--brand-from` at 3px)
- [ ] Icon buttons: `aria-label` with descriptive text
- [ ] Color contrast: AA minimum (4.5:1) for text, 3:1 for UI
- [ ] Semantic HTML: proper heading hierarchy, landmarks
- [ ] Keyboard: all actions reachable and operable via keyboard
- [ ] Live regions: SSE events announced via `aria-live="polite"`
- [ ] Reduced motion: `@media (prefers-reduced-motion: reduce)` disables Framer Motion

---

## 8. Build Order

1. **Design System & Layout Shell** — tokens, globals, AppShell, PageHeader, Panel, core primitives
2. **Landing / New Project** — hero, textarea, example chips, agent strip, sticky CTA
3. **Auth (Login/Signup)** — centered card, inline validation, show/hide password
4. **Plan Approval** — split layout, editable cards, sticky summary, approve button
5. **Live Run** — top bar, agent roster, trace timeline (mock events), file tree, review tabs, approval modal
6. **Final Output** — success header, file tree + code viewer, unresolved issues, download ZIP
7. **History** — searchable/filterable list, empty state, actions

After each page: verify `npx tsc --noEmit` passes, commit with clear message.

---

## 9. Dependencies to Add

```json
{
  "framer-motion": "^11.0.0",
  "lucide-react": "^0.400.0",
  "react-syntax-highlighter": "^15.5.0",
  "@dnd-kit/core": "^6.1.0",
  "@dnd-kit/sortable": "^8.0.0",
  "@dnd-kit/utilities": "^3.2.0"
}
```

---

*Ready for review. Please approve or request changes before implementation begins.*