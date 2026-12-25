from locust import HttpUser, between, task

class NoteflowUser(HttpUser):
    wait_time = between(0.1, 0.5)

    @task(4)
    def health(self):
        self.client.get('/health', name='/health')

    @task(1)
    def login_validation(self):
        # Intentionally invalid user: exercises the identity route without creating data.
        self.client.post('/api/auth/login', json={
            'email': 'load-test-user-does-not-exist@example.invalid',
            'password': 'not-a-real-password'
        }, name='/api/auth/login (invalid user)')
