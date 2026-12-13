import base64, io, os, sys, tempfile
os.environ["ARTAI_DATA"] = tempfile.mkdtemp()
for k in ("HF_TOKEN", "LLM_URL"): os.environ.pop(k, None)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
from fastapi.testclient import TestClient
from PIL import Image
import main

def client(email):
    c = TestClient(main.app)
    assert c.post("/api/register", json={"email": email, "password": "password123"}).status_code == 200
    return c

def test_journey(monkeypatch):
    monkeypatch.setattr(main, "generate", lambda prompt, negative: (Image.new("RGB", (32, 32)), "Test image provider"))
    a, b = client("a@x.com"), client("b@x.com")
    assert "password123" not in main.q("SELECT password FROM users")[0]["password"]
    assert TestClient(main.app).get("/api/works").status_code == 401
    assert a.post("/api/login", json={"email": "a@x.com", "password": "wrongpass1"}).status_code == 401
    assert a.post("/api/login", json={"email": "a@x.com", "password": "password123"}).status_code == 200
    s = a.post("/api/generate", json={"prompt": "magic library", "kind": "story"}).json()
    url = f"/api/works/{s['id']}"
    assert b.get(url + "/image").status_code == 404 and b.delete(url).status_code == 404
    assert a.put(url, json={"title": "T", "content": "Once", "published": True}).json()["content"] == "Once"
    assert b.get(url + "/image").status_code == 200
    b.post(url + "/like"); assert b.get("/api/feed").json()[0]["likes"] == 1
    b.post(url + "/like"); assert b.get("/api/feed").json()[0]["likes"] == 0
    b.post(url + "/comments", json={"body": "Lovely"}); assert a.get("/api/feed").json()[0]["comments"][0]["body"] == "Lovely"
    buf = io.BytesIO(); Image.new("RGB", (8, 8)).save(buf, "PNG")
    d = a.post("/api/drawings", json={"title": "D", "image": base64.b64encode(buf.getvalue()).decode()})
    assert d.status_code == 200 and len(a.get("/api/works").json()) == 2 and b.get("/api/works").json() == []
    assert a.delete(url).status_code == 200
    a.post("/api/logout"); assert a.get("/api/me").status_code == 401

def test_generate_uses_local_model_without_token(monkeypatch):
    class FakePipeline:
        def __call__(self, prompt, **kwargs):
            return type("Result", (), {"images": [Image.new("RGB", (64, 64))]})()

    monkeypatch.delenv("HF_TOKEN", raising=False)
    monkeypatch.setattr(main, "load_image_pipeline", lambda: FakePipeline())
    response = client("local-model@x.com").post("/api/generate", json={"prompt": "a quiet forest"})
    assert response.status_code == 200
    assert response.json()["source"] == "Local model: SD-Turbo (CPU)"
