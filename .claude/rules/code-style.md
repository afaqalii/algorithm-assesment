---
paths:
  - '**/*.ts'
  - '**/*.tsx'
---

# Clean Code Principles

These are mandatory engineering standards for this codebase. Every change must follow these principles.
Prefer explicit code.
Bad

```ts
const x = users?.filter((a) => a.r)?.map((x) => ({ ...x, s: 1 }))
```

Good

```ts
const activeUsers = users
  .filter((user) => user.isActive)
  .map((user) => ({
    ...user,
    status: 'active',
  }))
```

---

## Single Responsibility

Each:

- function
- hook
- component
- service
- file
  should do one thing.
  If a function requires multiple "and"s to describe it, split it.

---

## Keep Functions Small

Target:

- 10–30 lines
  Maximum:
- ~50 lines
  Extract logic into helper functions.

---

## Naming

Names should describe intent.
Good

```ts
calculateInvoiceTotal()
getUserPermissions()
updateWorkspaceMember()
isExpired
```

Bad

```ts
calc()
handle()
data()
temp()
value2
```
