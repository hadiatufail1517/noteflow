# NoteFlow lab architecture

Three application services share one PostgreSQL server. Only the frontend exposes a browser port in Compose.

```mermaid
flowchart LR
  U[Browser] --> F[React and Nginx]
  F -->|Notes and collaboration| N[Notes backend]
  F -->|Login and registration| I[Identity API]
  N -->|GET /api/auth/me| I
  I --> D[(PostgreSQL)]
  N --> D
```

| Compose service | Container port | Responsibility |
|---|---:|---|
| frontend | 8080 | Serve React and proxy API requests |
| notes | 5000 | Manage notes, sharing, messages and AI features |
| identity | 5000 | Register users, issue tokens and verify sessions |

The APIs share the backend Dockerfile and run in separate containers with different SERVICE_ROLE values. Each has its own Kubernetes Deployment and Service. The Notes HPA scales the backend independently. PostgreSQL uses a persistent volume claim.

## Verify the request flow

Run `docker compose up -d --build` and open http://localhost:8081. Register, sign in and save a note. The backend forwards the bearer token to Identity, which verifies it and looks up the user. Invalid sessions return 401. An unavailable Identity API or a three-second timeout returns 503 on protected requests.

In a local test environment, stop identity with `docker compose stop identity` and request the notes list again. Expect 503. Run `docker compose start identity` and retry after it becomes healthy. Verify that the saved note remains available.
