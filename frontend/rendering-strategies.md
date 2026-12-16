# DeskFlow rendering strategy

Build output symbols: ○ prerendered static, ƒ server-rendered on demand. In Next 15, this ISR page also prints as ○ and adds a Revalidate column; the 2m build annotation is the required 120-second interval.

| Page | Strategy | Justification |
|---|---|---|
| / | SSG (○) | Public product copy is independent of user data and can be cached globally. |
| /pricing | ISR, 120 seconds (○; Revalidate 2m) | Public plans are fetched from GET /api/v1/plans and refreshed periodically. |
| /login | Static shell + client form (○) | The form needs browser validation and inline submission feedback; no user data is rendered. |
| /register | Static shell + client form (○) | Company registration is interactive; its server validation errors remain inline. |
| /dashboard | SSR (ƒ) | Tenant/user authorization and counts/recent tickets must be current for each request. |
| /tickets | SSR shell + CSR query data (ƒ) | Server checks session; TanStack Query owns live filters, search, and pagination in the browser. |
| /tickets/[id] | Dynamic SSR initial view + CSR mutations (ƒ) | Initial ticket is authorization-checked on the server; comments/status stay live in the client. |
| /admin/users | SSR (ƒ) | Admin authorization and tenant-specific user data must be checked on the server. |
| /403 | Static (○) | The forbidden explanation is public and contains no user-specific data. |
