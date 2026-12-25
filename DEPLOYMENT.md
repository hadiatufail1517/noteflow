# Noteflow lab deployment guide

## Components

The React frontend is the web service. `backend/service-server.js` exposes two independently deployable Express services using the existing Sequelize models and controllers: identity/authentication and notes/collaboration. Both APIs share PostgreSQL. The frontend Nginx container routes `/api/auth` and `/api/users` to identity and other `/api` requests to notes.

## Jenkins setup

1. Create a Pipeline job that points to this GitHub repository and uses `Jenkinsfile` from the main branch.
2. In Jenkins **Manage Jenkins → Credentials**, add a Docker Hub access token as a username/password credential with ID `dockerhub-noteflow`. Use username `hadiatufail` and the access token as the password. Do not put credentials in Git.
3. Configure the GitHub webhook to `http(s)://<JENKINS_HOST>/github-webhook/`, content type `application/json`, and push events. Permit inbound webhook traffic to Jenkins only from the required source ranges and only when Jenkins is intentionally reachable.
4. Ensure the Jenkins agent can run Docker and Docker Compose v2, and has `kubectl` configured for the EC2 user's Minikube cluster. The pipeline uses `githubPush()` and tags each image with its Jenkins build number.
5. Create the Kubernetes secrets once, outside version control, before deploying:

   ```sh
   kubectl apply -f k8s/00-namespaces.yaml
   kubectl create secret generic noteflow-secrets -n noteflow \
     --from-literal=AUTH_SECRET="$(openssl rand -hex 32)" \
     --from-literal=POSTGRES_PASSWORD="$(openssl rand -hex 24)" \
     --from-literal=LLM_API_KEY="${LLM_API_KEY:-}"
   kubectl create secret generic grafana-admin -n noteflow-monitoring \
     --from-literal=password="$(openssl rand -hex 20)"
   ```

   Save the generated Grafana password in a secure location for the lab session. Never commit live credentials.

## Build and local smoke run

```sh
docker compose build
docker compose up -d postgres identity notes frontend
curl http://localhost:8080/
  curl http://localhost:8080/
```

The auth health route is exposed directly at `/health` on the service, so from inside the cluster use `http://noteflow-identity-api:5000/health`. For frontend browser smoke coverage, run `docker compose --profile e2e up -d postgres identity notes frontend selenium`, then `docker compose --profile e2e run --rm functional`.

## Minikube deployment and evidence collection

```sh
kubectl apply -f k8s/
kubectl get pods,svc,pvc,hpa -n noteflow -w
kubectl get pods,svc -n noteflow-monitoring
minikube service noteflow-frontend -n noteflow --url
minikube service grafana -n noteflow-monitoring --url
```

Prometheus is exposed on NodePort 30090; Grafana is exposed on NodePort 30300. Grafana's sample admin password in the manifest must be replaced before use. The dashboard is provisioned from `k8s/05-monitoring.yaml`.

Run Locust from the workstation (replace the target with the frontend service URL):

```powershell
.
scripts\run-load.ps1 -Target http://127.0.0.1:30080 -Users 100 -SpawnRate 10 -RunSeconds 180
```

While it runs, capture `kubectl get hpa,pods -n noteflow -w`, Prometheus targets and Grafana charts. Compare the before and after number of ready notes API replicas and record Locust request rate, median/p95 latency and failures. CPU must exceed the configured target for long enough to trigger scaling; a low CPU workload may correctly remain at the minimum.

For recovery and rolling update demonstrations:

```sh
kubectl get pods -n noteflow -o wide
kubectl delete pod -n noteflow -l app=noteflow-notes-api --wait=false
kubectl rollout status deployment/noteflow-notes-api -n noteflow
kubectl set image deployment/noteflow-notes-api notes-api=hadiatufail/noteflow-notes-api:<new-build-tag> -n noteflow
kubectl rollout status deployment/noteflow-notes-api -n noteflow
```

Send repeated HTTP health requests during pod deletion and the rollout, and save the terminal output/screenshots with timestamps. Do not describe these demonstrations as passed until the live checks succeed.

## Cleanup

After a documented verification delay, remove monitoring and application namespaces. Deleting the app namespace removes the PVC; whether the backing PV data is retained depends on the Minikube storage class reclaim policy. Remove local project containers/images only after image tags and logs have been recorded.

```sh
Start-Sleep -Seconds 300
kubectl delete namespace noteflow-monitoring --ignore-not-found
kubectl delete namespace noteflow --ignore-not-found
docker compose --profile e2e down --volumes --remove-orphans
docker image rm hadiatufail/noteflow-frontend:latest hadiatufail/noteflow-notes-api:latest hadiatufail/noteflow-identity-api:latest
```

## Limitations to disclose

- Existing application domain modules still share one codebase and Sequelize model registry. The service entry points establish independently deployable runtime boundaries; further domain-level extraction and API contract tests are needed for stronger service autonomy.
- The provided Locust scenario generates read-only health and failed-login traffic. It is safe for a demo account and creates no notes, but the invalid-login path does not model authenticated note CRUD or AI traffic.
- Prometheus uses ephemeral storage in this Minikube lab manifest. It is for demonstration and its time series are lost when the pod is recreated.
- Secrets and default passwords in YAML are placeholders and must be replaced before a live run.
