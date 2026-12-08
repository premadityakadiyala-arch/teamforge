# TeamForge - Multi-Agent AI Software Team

A hackathon project implementing a multi-agent AI software team that turns plain-language project ideas into working web applications.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React + Vite)                      │
│  Idea Input → Plan Approval → Live Trace → Review Loop → Final Out │
└─────────────────────────────────┬───────────────────────────────────┘
                                  │ HTTP + SSE
                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       BACKEND (Node + Express)                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌───────────┐  │
│  │ Auth Routes │  │ Runs Routes │  │  SSE Stream │  │ Workspace │  │
│  └─────────────┘  └─────────────┘  └─────────────┘  └───────────┘  │
│         │                │                │                │        │
│         └────────────────┼────────────────┼────────────────┘        │
│                          ▼                ▼                          │
│              ┌─────────────────────────────────────────┐             │
│              │           ORCHESTRATOR                  │             │
│              │  - Turn counter (max 15)               │             │
│              │  - Review rounds (max 3)               │             │
│              │  - Retry logic (max 2)                 │             │
│              │  - State machine                       │             │
│              └─────────────────────────────────────────┘             │
│         │         │         │         │                              │
│         ▼         ▼         ▼         ▼                              │
│  ┌──────────┐ ┌────────┐ ┌──────────┐ ┌─────────┐                  │
│  │   PM     │ │Architect│ │ Developer│ │Reviewer │                  │
│  └──────────┘ └────────┘ └──────────┘ └─────────┘                  │
│       │           │           │           │                          │
│       └───────────┼───────────┼───────────┘                          │
│                   ▼                                               │
│         ┌─────────────────┐                                        │
│         │   TOOL LAYER    │                                        │
│         │  - write_file  │                                        │
│         │  - run_checker │                                        │
│         │  - search_docs │                                        │
│         └─────────────────┘                                        │
└─────────────────────────────────┬───────────────────────────────────┘
                                  │ Prisma
                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    DATABASE (Supabase PostgreSQL)                   │
│  Users, Runs, AgentMessages, ToolLogs, AuditLogs                   │
└─────────────────────────────────────────────────────────────────────┘
```

## Agent Flow

```
User Idea
    │
    ▼
┌─────────────────────┐
│  PRODUCT MANAGER    │  →  Requirements, Features, Tasks (JSON)
│  - Clarifying Qs    │
└─────────┬───────────┘
          │ User Approves Plan
          ▼
┌─────────────────────┐
│    ARCHITECT        │  →  Tech Stack, Folder Structure, Data Model, API Design
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│    DEVELOPER        │  →  Writes code file-by-file using write_file tool
│  - write_file tool  │
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│    REVIEWER/QA      │  →  Runs code checker, returns issues (JSON)
│  - run_checker tool │
└─────────┬───────────┘
          │ Issues found?
          ├──── Yes ──► Back to DEVELOPER (max 3 rounds)
          │
          No
          ▼
┌─────────────────────┐
│    FINAL OUTPUT     │  →  Zip file, Summary, File Tree
└─────────────────────┘
```

## Project Structure

```
teamforge/
├── backend/
│   ├── src/
│   │   ├── config/          # Zod-validated configuration
│   │   ├── db/              # Prisma client
│   │   ├── auth/            # JWT + bcrypt authentication
│   │   ├── agents/          # Agent definitions (Phase 2)
│   │   ├── tools/           # Tool implementations (Phase 2)
│   │   ├── services/        # Business logic services
│   │   ├── routes/          # Express routes
│   │   ├── middleware/      # Auth, error handling
│   │   ├── types/           # TypeScript types
│   │   └── index.ts         # App entry point
│   ├── prisma/
│   │   └── schema.prisma    # Database schema
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/      # Reusable UI components
│   │   ├── pages/           # Page components
│   │   ├── hooks/           # Custom React hooks
│   │   ├── services/        # API client (Axios)
│   │   ├── store/           # Zustand state management
│   │   ├── types/           # Shared types
│   │   └── App.tsx
│   └── index.html
├── shared/
│   └── types.ts             # Shared TypeScript types
└── package.json             # Root workspace
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, React Router, Zustand, Axios |
| Backend | Node.js, Express, TypeScript, Prisma ORM |
| Database | Supabase PostgreSQL |
| Auth | JWT, bcryptjs |
| AI | Anthropic Claude API (SDK) |
| Real-time | Server-Sent Events (SSE) |
| Validation | Zod |

## Setup

### Prerequisites

- Node.js 20+
- Supabase account (for PostgreSQL)
- Anthropic API key

### Backend Setup

```bash
cd backend
cp .env.example .env
# Edit .env with your values:
# - DATABASE_URL (from Supabase)
# - ANTHROPIC_API_KEY (from Anthropic Console)
# - JWT_SECRET (generate a secure random string)

npm install
npm run db:generate
npm run db:push
npm run dev
```

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

### Root Workspace

```bash
npm install
npm run dev  # Runs both backend and frontend
```

## Environment Variables

### Backend (.env)

```env
# Database - Supabase PostgreSQL
DATABASE_URL="postgresql://postgres:password@db.xxx.supabase.co:5432/postgres"

# Authentication
JWT_SECRET="your-super-secret-jwt-key-min-32-chars"
JWT_EXPIRES_IN="7d"
BCRYPT_ROUNDS=12

# Anthropic Claude API
ANTHROPIC_API_KEY="sk-ant-your-api-key"
ANTHROPIC_MODEL="claude-3-5-sonnet-20241022"

# Server
PORT=3001
NODE_ENV="development"
FRONTEND_URL="http://localhost:5173"

# Run Limits
MAX_TURNS_PER_RUN=15
MAX_REVIEW_ROUNDS=3
MAX_RETRIES_PER_AGENT=2

# Workspace
WORKSPACE_BASE_PATH="./workspace"

# Cost Control
MAX_TOKENS_PER_RUN=100000
MAX_COST_PER_RUN_USD=5.00
```

## Security Features

- **Prompt Injection Protection**: User input and tool outputs are treated as untrusted data, never as instructions
- **Sandboxed Workspace**: Each run gets an isolated temp folder; path traversal blocked
- **Audit Logging**: All plans, approvals, rejections, and actions logged
- **Risk Levels**: LOW/MEDIUM/HIGH actions; MEDIUM/HIGH require user approval
- **Rate Limiting**: API rate limiting per IP
- **Secrets Management**: API keys only in backend env vars, never in frontend or repo
- **Input Validation**: All inputs validated with Zod schemas

## API Endpoints

### Auth
- `POST /api/auth/signup` - Create account
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Runs
- `POST /api/runs` - Create new run
- `GET /api/runs` - List user's runs
- `GET /api/runs/:id` - Get run details
- `PUT /api/runs/:id/approve` - Approve PM plan
- `POST /api/runs/:id/stop` - Stop running run
- `GET /api/runs/:id/stream` - SSE stream for live updates

### Workspace (Phase 2+)
- `GET /api/runs/:id/workspace/tree` - Get file tree
- `GET /api/runs/:id/workspace/file` - Get file content
- `GET /api/runs/:id/workspace/zip` - Download zip

## Development Phases

- ✅ **Phase 0**: Architecture & folder structure
- ✅ **Phase 1**: Project scaffold, auth, database, environment
- 🔄 **Phase 2**: Orchestrator, agents, tools, turn limits
- ⏳ **Phase 3**: Review loop, retries, error handling, audit log
- ⏳ **Phase 4**: Frontend live trace, approvals, stop button, history
- ⏳ **Phase 5**: Testing with 3 project ideas, bug fixes, polish
- ⏳ **Phase 6**: Deployment, README, demo video

## License

MIT