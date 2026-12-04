# Global leaderboards (staged, not deployed)
- Apply schema.sql to dedicated Supabase project; enable anonymous sign-in with appropriate abuse protection and review RLS/grants.
- Provide only project URL and public publishable key to the clients; never expose privileged credentials.
- Defuse: submit only completed timed challenges. Extreme Launch: submit only a complete 18-level campaign, separated by easy/hard. Sky Vanguard: submit on official mission settlement. Gravity Courier: recover original source before integration.
- Add explicit global rank entry in lobby and settlement; list paginated players and highlight current rank; show network/auth failure, never fake or fall back to local rankings.
- Existing games and deployment remain untouched until remote database and real score submit/read verified.
- Anonymous sign-in gives a browser identity. Cross-device identity requires a permanent sign-in/account link. Score ranges and rate limiting are preliminary only: actual competition needs authoritative server-side validation or replay verification. Validate score limits against game rules before release.
