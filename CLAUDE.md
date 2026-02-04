# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a minimal Express TypeScript starter application. It provides a basic HTTP server with Express.js and TypeScript configuration for quick prototyping or as a foundation for building REST APIs.

## Development Commands

```bash
# Development - runs TypeScript directly with ts-node (no build step)
npm run dev

# Build - compiles TypeScript to JavaScript in dist/
npm run build

# Production - runs the compiled JavaScript
npm start
```

## Architecture

- **Entry point**: `src/server.ts`
- **Build output**: `dist/` (can be deleted - regenerated on build)
- **TypeScript config**: `tsconfig.json` (targets ES2020, CommonJS modules)

### Existing Routes

- `GET /` - Returns JSON greeting message
- `GET /api/health` - Health check endpoint with timestamp

## Adding New Features

This is intentionally minimal. Common additions:

### Add a new route
```bash
# In src/server.ts, add routes after the existing ones:
app.get('/api/your-endpoint', (req: Request, res: Response) => {
  res.json({ data: 'your response' });
});
```

### Add middleware
```typescript
app.use(yourMiddlewareFunction);
```

### Static file serving
```typescript
app.use(express.static('public'));
```

## Dependencies

- `express` - Web framework
- `@types/express`, `@types/node` - TypeScript definitions
- `ts-node` - Run TypeScript directly without precompiling
- `typescript` - TypeScript compiler

## Notes

- Port defaults to 3000, configurable via `PORT` environment variable
- JSON body parsing and URL-encoded middleware are already configured
- TypeScript strict mode is enabled
