# Demo seed data

This seed creates or updates only the fixed demo records in a **local development database**. It does not clear tables or remove existing records. It refuses to run unless `NODE_ENV=development`, `DEMO_SEED_CONFIRM_LOCAL=true`, and `DATABASE_URL` points to `localhost`, `127.0.0.1`, or `::1`.

Run from the backend directory after applying the existing development migrations:

```sh
DEMO_SEED_CONFIRM_LOCAL=true npm run db:seed:demo
```

The existing local `.env` must point to a development database. The script does not print the connection URL. It is safe to rerun: demo records use stable IDs and are upserted.

All demo accounts use the password `NurycoDemo2026!`:

| Role | Email |
|---|---|
| Founder | `founder.demo@nuryco.local` |
| Manager | `manager.arif.demo@nuryco.local` |
| Manager | `manager.maya.demo@nuryco.local` |
| Freelancer | `freelancer.raka.demo@nuryco.local` |
| Freelancer | `freelancer.sinta.demo@nuryco.local` |
| Freelancer | `freelancer.dimas.demo@nuryco.local` |
| Freelancer | `freelancer.ayu.demo@nuryco.local` |

The seed includes four clients and projects, branches, briefs, twelve assigned tasks, pending/approved/rejected submissions, and a revision note. Passwords are hashed with bcrypt using the same cost factor as account creation in the application. These shared demo credentials are not for production; do not run the seed against a remote or production database.
