# Production Supabase workflow

- Use the connected Supabase MCP server and Supabase CLI for Tech in Air database updates and deployments.
- Production Supabase project reference: `lwkqowabpzdkjxedieua`.
- Before changing production, inspect the existing database and migration history. Check for duplicate or already-applied migrations.
- Create and verify a database backup before production migrations.
- Test migration changes and related code before production deployment.
- Use Supabase MCP for database inspection and approved migrations. Use Supabase CLI for Edge Function deployments when needed.
- Preserve customer data, orders, payments, reviews, coupons, authentication, and existing security policies.
- Never expose credentials, tokens, or secrets.
- Obtain one consolidated, explicit approval before any production deployment. After approval, perform the approved deployment directly; do not ask the user to run each command manually.
- After deployment, verify database changes, deployed Edge Functions, and application functionality.
- Keep the existing Customer and Admin projects separate. Do not create duplicate projects.
- Respect a request to inspect or prepare only: do not modify Supabase unless explicitly approved.
