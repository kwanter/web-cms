# Frontend Environment Variables Matrix

**Source**: `frontend/.env.example`  
**Generated**: 2026-03-27T17:32:00+08:00  
**Framework**: Next.js 16 (TypeScript, React 19)

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `FRONTEND_URL` | ✅ Yes | `http://localhost:3000` | Public URL where the frontend is served |
| `BACKEND_API_BASE_URL` | ✅ Yes | `http://localhost:8000/api/v1/public` | Backend API base endpoint |

---

## Variable Descriptions

### FRONTEND_URL
- **Purpose**: Canonical URL of the frontend application
- **Usage**: SEO, meta tags, redirect URLs, CORS configuration
- **Development**: `http://localhost:3000`
- **Production**: `https://your-domain.com`

### BACKEND_API_BASE_URL
- **Purpose**: Base URL for all backend API requests
- **Usage**: API client configuration, server-side data fetching
- **Development**: `http://localhost:8000/api/v1/public`
- **Production**: `https://api.your-domain.com/api/v1/public`

---

## Quick Setup Commands

```bash
cd frontend

# Copy environment file
cp .env.example .env.local

# Edit .env.local with your values
# FRONTEND_URL and BACKEND_API_BASE_URL

# Install dependencies
bun install

# Run dev server
bun run dev
```

## Environment File Priority

Next.js uses the following priority (highest to lowest):

1. `.env.$(NODE_ENV).local` - Local overrides for specific environment
2. `.env.local` - Local overrides (not committed to git)
3. `.env.$(NODE_ENV)` - Environment-specific defaults
4. `.env` - Default values

## Security Notes

- ✅ Variables in `.env.local` are **not exposed to browser** unless prefixed with `NEXT_PUBLIC_`
- ✅ The current variables are **server-safe** (no `NEXT_PUBLIC_` prefix needed)
- ⚠️ Never prefix sensitive variables with `NEXT_PUBLIC_` as they become visible in client bundles
- ⚠️ Never commit `.env.local` to version control (it contains local secrets)

## Related Backend URLs

| Service | Default URL |
|---------|-------------|
| Backend API | `http://localhost:8000/api/v1/public` |
| Frontend Dev | `http://localhost:3000` |

---

## Comparison with Backend Env

| Frontend Var | Backend Equivalent | Notes |
|--------------|-------------------|-------|
| `FRONTEND_URL` | `FRONTEND_URL` | Should match |
| `BACKEND_API_BASE_URL` | `APP_URL` + `/api/v1/public` | Points to backend API |
