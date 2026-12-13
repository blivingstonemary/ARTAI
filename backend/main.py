import base64, hashlib, io, json, os, secrets, sqlite3, urllib.request, uuid
from pathlib import Path
from threading import Lock
from PIL import Image
from fastapi import FastAPI, HTTPException, Request, Response, Depends
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

DATA = Path(os.getenv("ARTAI_DATA", Path(__file__).parent / "uploads")); DATA.mkdir(parents=True, exist_ok=True)
def db():
    c = sqlite3.connect(DATA / "artai.db"); c.row_factory = sqlite3.Row; c.execute("PRAGMA foreign_keys=ON"); return c
def q(sql, *a):
    c = db()
    try:
        with c:
            cur = c.execute(sql, a); return [dict(r) for r in cur.fetchall()] if cur.description else cur.lastrowid
    finally: c.close()
U = "REFERENCES users(id) ON DELETE CASCADE"
for s in [
 "users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,name TEXT,password TEXT,bio TEXT DEFAULT '',interests TEXT DEFAULT '[]')",
 f"sessions(token TEXT PRIMARY KEY,user_id INTEGER {U})",
 f"works(id INTEGER PRIMARY KEY,user_id INTEGER {U},kind TEXT,title TEXT,prompt TEXT DEFAULT '',content TEXT DEFAULT '',file TEXT,source TEXT,published INTEGER DEFAULT 0,created TEXT DEFAULT CURRENT_TIMESTAMP)",
 f"likes(user_id INTEGER {U},work_id INTEGER REFERENCES works(id) ON DELETE CASCADE,PRIMARY KEY(user_id,work_id))",
 f"comments(id INTEGER PRIMARY KEY,user_id INTEGER {U},work_id INTEGER REFERENCES works(id) ON DELETE CASCADE,body TEXT)"]:
    q("CREATE TABLE IF NOT EXISTS " + s)

app = FastAPI(title="ARTAI")
_image_pipeline = None
_image_pipeline_lock = Lock()
def hashpw(p, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + "$" + hashlib.scrypt(p.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()
def user(r: Request):
    u = q("SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE token=?", r.cookies.get("sid", ""))
    if not u: raise HTTPException(401, "Please log in")
    return u[0]
def public(u): return {"id": u["id"], "name": u["name"], "email": u["email"], "bio": u["bio"], "interests": json.loads(u["interests"])}
def start(res, uid):
    t = secrets.token_urlsafe(32); q("INSERT INTO sessions VALUES(?,?)", t, uid)
    res.set_cookie("sid", t, httponly=True, samesite="strict", max_age=604800)

class Auth(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=128)
    name: str = Field("", max_length=40)
@app.post("/api/register")
def register(a: Auth, res: Response):
    try: uid = q("INSERT INTO users(email,name,password) VALUES(?,?,?)", a.email.lower(), a.name.strip() or a.email.split("@")[0], hashpw(a.password))
    except sqlite3.IntegrityError: raise HTTPException(409, "That email is already registered")
    start(res, uid); return {"ok": True}
@app.post("/api/login")
def login(a: Auth, res: Response):
    u = q("SELECT * FROM users WHERE email=?", a.email.lower())
    if not u or not secrets.compare_digest(u[0]["password"], hashpw(a.password, u[0]["password"].split("$")[0])):
        raise HTTPException(401, "Wrong email or password")
    start(res, u[0]["id"]); return {"ok": True}
@app.post("/api/logout")
def logout(r: Request, res: Response):
    q("DELETE FROM sessions WHERE token=?", r.cookies.get("sid", "")); res.delete_cookie("sid"); return {"ok": True}
@app.get("/api/me")
def me(u=Depends(user)): return public(u)
class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=40); bio: str = Field("", max_length=300); interests: list[str] = []
@app.put("/api/me")
def update_me(p: Profile, u=Depends(user)):
    q("UPDATE users SET name=?,bio=?,interests=? WHERE id=?", p.name, p.bio, json.dumps(p.interests), u["id"]); return {"ok": True}

def load_image_pipeline():
    global _image_pipeline
    if _image_pipeline is None:
        with _image_pipeline_lock:
            if _image_pipeline is None:
                try:
                    import torch
                    from diffusers import AutoPipelineForText2Image
                except ImportError as e:
                    raise HTTPException(503, "Local image model packages are missing. Install CPU PyTorch and the backend requirements.") from e
                torch.set_num_threads(max(1, min(os.cpu_count() or 1, 8)))
                model = os.getenv("ARTAI_IMAGE_MODEL", "stabilityai/sd-turbo")
                try:
                    _image_pipeline = AutoPipelineForText2Image.from_pretrained(model, torch_dtype=torch.float32, use_safetensors=True)
                    _image_pipeline.to("cpu")
                except Exception as e:
                    print("Local image model load failed:", e)
                    raise HTTPException(503, "Could not load the local image model. Check your internet connection and available disk space for its first download.") from e
    return _image_pipeline
def generate(prompt, negative):
    try:
        image = load_image_pipeline()(prompt, num_inference_steps=1, guidance_scale=0.0).images[0]
        return image.convert("RGB"), "Local model: SD-Turbo (CPU)"
    except HTTPException:
        raise
    except Exception as e:
        print("Local image generation failed:", e)
        raise HTTPException(502, "The local image model could not generate this image. Try a shorter prompt or check available memory.") from e
def save(img):
    name = uuid.uuid4().hex + ".png"; img.save(DATA / name); return name
def own(wid, u):
    w = q("SELECT * FROM works WHERE id=? AND user_id=?", wid, u["id"])
    if not w: raise HTTPException(404, "Not found")
    return w[0]
class Gen(BaseModel):
    prompt: str = Field(min_length=3, max_length=800); kind: str = Field("painting", pattern="^(painting|story)$")
    style: str = ""; mood: str = ""; negative: str = ""; ratio: str = "1:1"
@app.post("/api/generate")
def gen(g: Gen, u=Depends(user)):
    full = ", ".join(x for x in [g.prompt, g.style, g.mood] if x)
    img, source = generate(full, g.negative)
    w, h = {"16:9": (768, 432), "9:16": (432, 768), "4:3": (768, 576)}.get(g.ratio, (768, 768))
    s = min(img.width / w, img.height / h); cw, ch = int(w*s), int(h*s); x, y = (img.width-cw)//2, (img.height-ch)//2
    wid = q("INSERT INTO works(user_id,kind,title,prompt,file,source) VALUES(?,?,?,?,?,?)", u["id"], g.kind, g.prompt[:50], g.prompt, save(img.crop((x, y, x+cw, y+ch)).resize((w, h))), source)
    return own(wid, u)
class Drawing(BaseModel):
    title: str = Field(min_length=1, max_length=100); image: str = Field(max_length=8_000_000)
@app.post("/api/drawings")
def drawing(d: Drawing, u=Depends(user)):
    try: img = Image.open(io.BytesIO(base64.b64decode(d.image.split(",")[-1]))).convert("RGB")
    except Exception: raise HTTPException(400, "Invalid image")
    return own(q("INSERT INTO works(user_id,kind,title,file,source) VALUES(?,?,?,?,?)", u["id"], "drawing", d.title, save(img), "Hand drawn"), u)
class Edit(BaseModel):
    title: str = Field(max_length=100); content: str = Field("", max_length=50000); published: bool = False
@app.put("/api/works/{wid}")
def edit(wid: int, e: Edit, u=Depends(user)):
    own(wid, u); q("UPDATE works SET title=?,content=?,published=? WHERE id=?", e.title, e.content, int(e.published), wid); return own(wid, u)
@app.delete("/api/works/{wid}")
def delete(wid: int, u=Depends(user)):
    w = own(wid, u); q("DELETE FROM works WHERE id=?", wid); (DATA / w["file"]).unlink(missing_ok=True); return {"ok": True}
@app.get("/api/works")
def works(u=Depends(user)): return q("SELECT * FROM works WHERE user_id=? ORDER BY id DESC", u["id"])
def visible(wid, u):
    w = q("SELECT * FROM works WHERE id=? AND (published=1 OR user_id=?)", wid, u["id"])
    if not w: raise HTTPException(404, "Not found")
    return w[0]
@app.get("/api/works/{wid}/image")
def image(wid: int, u=Depends(user)): return FileResponse(DATA / visible(wid, u)["file"])
@app.get("/api/feed")
def feed(u=Depends(user)):
    rows = q("""SELECT w.id,w.kind,w.title,w.content,w.prompt,w.created,x.name author,x.bio,
      (SELECT COUNT(*) FROM likes WHERE work_id=w.id) likes,
      EXISTS(SELECT 1 FROM likes WHERE work_id=w.id AND user_id=?) liked
      FROM works w JOIN users x ON x.id=w.user_id WHERE published=1 ORDER BY w.id DESC""", u["id"])
    for r in rows: r["comments"] = q("SELECT c.body,x.name author FROM comments c JOIN users x ON x.id=c.user_id WHERE work_id=? ORDER BY c.id", r["id"])
    return rows
@app.post("/api/works/{wid}/like")
def like(wid: int, u=Depends(user)):
    if not visible(wid, u)["published"]: raise HTTPException(400, "Not published")
    if q("SELECT 1 FROM likes WHERE user_id=? AND work_id=?", u["id"], wid): q("DELETE FROM likes WHERE user_id=? AND work_id=?", u["id"], wid)
    else: q("INSERT OR IGNORE INTO likes VALUES(?,?)", u["id"], wid)
    return {"ok": True}
class Comment(BaseModel): body: str = Field(min_length=1, max_length=500)
@app.post("/api/works/{wid}/comments")
def comment(wid: int, c: Comment, u=Depends(user)):
    if not visible(wid, u)["published"]: raise HTTPException(400, "Not published")
    q("INSERT INTO comments(user_id,work_id,body) VALUES(?,?,?)", u["id"], wid, c.body); return {"ok": True}
@app.get("/api/stats")
def stats(u=Depends(user)):
    i = u["id"]
    return {"likes": q("SELECT COUNT(*) n FROM likes l JOIN works w ON w.id=l.work_id WHERE w.user_id=?", i)[0]["n"],
      "week": q("SELECT date(created) day,COUNT(*) n FROM works WHERE user_id=? AND created>=date('now','-6 days') GROUP BY day", i)}
class Assist(BaseModel):
    task: str = Field(max_length=60); text: str = Field(min_length=1, max_length=20000)
@app.post("/api/assist")
def assist(a: Assist, u=Depends(user)):
    if not os.getenv("LLM_URL"): raise HTTPException(503, "AI writing help is off. Set LLM_URL in .env (see README).")
    body = {"model": os.getenv("LLM_MODEL", "llama3.2"), "messages": [{"role": "system", "content": "You help a writer. Task: " + a.task}, {"role": "user", "content": a.text}]}
    try:
        req = urllib.request.Request(os.environ["LLM_URL"], json.dumps(body).encode(), {"Content-Type": "application/json", "Authorization": "Bearer " + os.getenv("LLM_KEY", "none")})
        return {"suggestion": json.load(urllib.request.urlopen(req, timeout=120))["choices"][0]["message"]["content"]}
    except Exception: raise HTTPException(502, "The language model did not respond")
