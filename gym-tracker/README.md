# JARVIS Fitness

A mobile-first personal workout, recovery, reminder and nutrition tracker.

Stack: React + Vite + Lucide, Node.js + Express + MongoDB Atlas (Mongoose), Vercel deployment and PWA install support.

Features:
- Invitation-code-protected multi-user registration with JWT authentication
- Daily workout log with sets, reps, load, RPE and session notes
- Readiness-aware daily plan generation, training history and recovery spacing
- Gym equipment inventory that learns from exercises logged and can be confirmed or edited
- Custom reminders for water, gym sessions, meals, supplements and anything else
- Vegetarian-friendly meal log, macro tracking, AI text/photo food analysis via Vercel AI Gateway, and editable meal estimates
- Weight, sleep, water and steps check-ins
- JARVIS coach endpoint with guided fallback; configure OPENAI_API_KEY for model-powered coaching
- Mobile responsive UI, installable PWA and offline shell
- Reminder notifications are delivered while the app is active; persistent scheduled push notifications require a push service integration

Local setup: copy .env.example to .env, configure MONGODB_URI, JWT_SECRET and OWNER_EMAIL, run npm install, then npm run dev.

The first registered account is the owner account and must use OWNER_EMAIL. Additional accounts can register only when REGISTRATION_INVITE_CODE is configured; share that secret privately with invited users. Use a randomly generated value of at least 24 characters and rotate it when access should stop. Workouts, meals, reminders, progress metrics, equipment and push subscriptions are scoped to each signed-in user. Never commit environment files or secrets.