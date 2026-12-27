from uuid import uuid4
from locust import HttpUser, between, task
from locust.exception import StopUser


class NotesUser(HttpUser):
    wait_time = between(0.05, 0.2)

    def on_start(self):
        uid = uuid4().hex
        response = self.client.post("/api/auth/register", json={
            "name": "Load test", "email": uid + "@example.com", "password": "Lab!" + uid})
        if response.status_code != 201:
            raise StopUser()
        self.client.headers.update({"Authorization": "Bearer " + response.json()["token"]})

    @task
    def list_notes(self):
        self.client.get("/api/notes")
