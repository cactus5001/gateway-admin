# VPS Build Fix — Missing `signup-view.tsx`

## Problem
Commit `e07255b` on the VPS GitHub repo added this line to `src/app/page.tsx`:

```tsx
import { SignupView } from "@/components/gateway/views/signup-view";
```

…but **forgot to include the actual file** `src/components/gateway/views/signup-view.tsx`.
The Next.js production build fails with:

```
Module not found: Can't resolve '@/components/gateway/views/signup-view'
```

The old (healthy) container is still running, so the site stays up — but every
new deploy fails until the file is added.

## The Missing File
The file **already exists in the development sandbox** and is complete:
- 1,024 lines, exports `SignupView` (named export, matches the import)
- A 4-step business onboarding wizard (Business Profile → Admin Account →
  Telegram 2FA → Confirm & Launch) that POSTs to `/api/signup`
- Lint-clean, all imports resolve, dev server runs without errors
- Both API routes it calls (`/api/signup`, `/api/signup/telegram-test`) exist

## How to Fix (pick ONE method)

### Method A — Apply the git patch (recommended)
From the **root of the VPS repo** (the one Coolify pulls from):

```bash
# copy 0001-add-signup-view.patch into the repo root, then:
git apply 0001-add-signup-view.patch
git add src/components/gateway/views/signup-view.tsx
git commit -m "fix: add missing signup-view.tsx (resolves e07255b build break)"
git push
```

Then in Coolify, click **Redeploy** (or push a new commit to trigger a build).

### Method B — Copy the file directly
```bash
# copy signup-view.tsx into the repo at:
#   src/components/gateway/views/signup-view.tsx
mkdir -p src/components/gateway/views
cp /path/to/signup-view.tsx src/components/gateway/views/signup-view.tsx
git add src/components/gateway/views/signup-view.tsx
git commit -m "fix: add missing signup-view.tsx"
git push
```

### Method C — Quick rollback (if you don't want signup yet)
Remove the import instead of adding the file:

```bash
# in src/app/page.tsx, delete line 27:
#   import { SignupView } from "@/components/gateway/views/signup-view";
# and delete the two `view === "signup"` blocks (lines ~149-151 and ~186-188)
git commit -am "revert: remove SignupView import until component lands"
git push
```

## Verification After Fix
Once the build succeeds:
1. Visit `https://logicpay.org` — should load the landing page
2. Click **Sign up** / business onboarding link → 4-step wizard should render
3. Supreme admin still works: login → "⚡ Supreme Admin" → `logicpay_root` / `LogicPayRoot@2026`

## Files in this folder
| File | Purpose |
|------|---------|
| `signup-view.tsx` | The complete missing component (1,024 lines) |
| `0001-add-signup-view.patch` | Clean git patch that adds only this file |
| `README.md` | This file |
