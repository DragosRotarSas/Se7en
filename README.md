# Next.js starter

Use Node.js 24 and npm. From this folder, run

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and click **Check API**. The client component in
`app/health-check.tsx` requests `GET /api/health` from `app/api/health/route.ts`.
The endpoint returns `{"status":"ok"}`.

Edit `app/page.tsx` for the homepage, `app/layout.tsx` for shared markup,
and `app/globals.css` for styles. No environment variables are required.

Run `npm run typecheck` to check types. For production, run `npm run build`
followed by `npm start`.
