# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

健身打卡 (Fitness Check-in App) - A web application for tracking workout sessions, viewing calendar history, and competing on leaderboards.

## Architecture

### Frontend Stack
- Vanilla HTML/CSS/JS (no framework)
- Single-page app with tab-based navigation (今日, 日历, 排行, 记录, 设置)
- localStorage for offline data fallback

### Backend
- **Supabase** (https://supabase.com/) - Cloud backend for authentication and database
- Three tables: `user_data` (training records), `rankings` (leaderboard), `nicknames` (username mappings)
- JWT token stored in localStorage (`supabase_token`) for persistent login

### Key Files
- `app.js` - Main application logic, Supabase API calls, UI state management
- `index.html` - Page structure and DOM elements
- `styles.css` - UI styling (Apple-style design)

## Running the App

**IMPORTANT**: Due to CORS restrictions, this app must be served via HTTP server, not opened directly as `file://`.

```bash
cd E:/dakaApp
npx serve .
```
Then open http://localhost:3000

Or use the provided batch file:
```
启动打卡App.bat
```

## Supabase Configuration

### 1. Create Supabase Project
1. Visit https://supabase.com and create an account
2. Create a new project
3. Go to Project Settings -> API to get:
   - `SUPABASE_URL` - Project URL
   - `SUPABASE_ANON_KEY` - Anonymous key (public)

### 2. Update App Configuration
In `app.js`, update the Supabase configuration:
```javascript
const SUPABASE_URL = "https://your-project.supabase.co";
const SUPABASE_ANON_KEY = "your-anon-key";
```

### 3. Configure Database Tables
Create the following tables in Supabase SQL Editor:

```sql
-- 用户训练数据表
CREATE TABLE user_data (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
    records JSONB DEFAULT '[]',
    checkins JSONB DEFAULT '[]',
    profile JSONB DEFAULT '{}',
    weight_history JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 排行榜表
CREATE TABLE rankings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE,
    nickname TEXT,
    streak INTEGER DEFAULT 0,
    total_days INTEGER DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 昵称映射表
CREATE TABLE nicknames (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    nickname TEXT NOT NULL UNIQUE,
    user_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_user_data_user_id ON user_data(user_id);
CREATE INDEX idx_rankings_user_id ON rankings(user_id);
CREATE INDEX idx_rankings_streak ON rankings(streak DESC);
CREATE INDEX idx_nicknames_nickname ON nicknames(nickname);
```

### 4. Configure Row Level Security (RLS)

```sql
-- 启用 RLS
ALTER TABLE user_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE rankings ENABLE ROW LEVEL SECURITY;
ALTER TABLE nicknames ENABLE ROW LEVEL SECURITY;

-- 用户只能操作自己的数据
CREATE POLICY "Users can CRUD own user_data" ON user_data
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can CRUD own rankings" ON rankings
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can CRUD own nicknames" ON nicknames
    FOR ALL USING (auth.uid() = user_id);

-- 排行榜允许所有人读取
CREATE POLICY "Anyone can read rankings" ON rankings
    FOR SELECT USING (true);
```

### 5. API Endpoints Used

| 功能 | 端点 | 方法 |
|------|------|------|
| 登录 | `/auth/v1/token?grant_type=password` | POST |
| 注册 | `/auth/v1/signup` | POST |
| 验证用户 | `/auth/v1/user` | GET |
| 获取用户数据 | `/rest/v1/user_data?user_id=eq.{id}` | GET |
| 保存用户数据 | `/rest/v1/user_data` | POST/PATCH |
| 获取排行榜 | `/rest/v1/rankings?order=streak.desc&limit=10` | GET |
| 更新排名 | `/rest/v1/rankings` | POST/PATCH |
| 昵称检查 | `/rest/v1/nicknames?nickname=eq.{nickname}` | GET |

## Data Flow

1. User authenticates via Supabase Auth (`/auth/v1/signup`, `/auth/v1/token`)
2. Training data syncs to `user_data` table
3. Leaderboard data syncs to `rankings` table
4. Nickname uniqueness managed via `nicknames` table
5. localStorage acts as offline cache; cloud data takes precedence when available

## Important Notes

- The app was migrated from Bmob to Supabase
- Supabase uses PostgREST API for database operations
- Query syntax: `?column=eq.value` for filters, `&order=column.desc` for sorting
- Tracking Prevention in Windows may block CDN resources when opening as `file://` - always use HTTP server