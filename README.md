# ARTAI: Imagine. Create. Express. Share.
A web platform for painting, image-inspired story writing and drawing, with a personal gallery and community. It brings creating and sharing into one place.

## Features
Accounts (scrypt hashing, HttpOnly cookie sessions), art-form selection, dashboard from real data, image generation, story drafts with autosave, drawing canvas, gallery, community (likes, comments, search, popular), profile.

## Run on Windows (Python 3.10+, Node 18+)
Terminal 1, from the project folder:

    python -m venv .venv
    .venv\Scripts\activate
    pip install -r backend\requirements.txt
    copy .env.example .env
    uvicorn main:app --app-dir backend --env-file .env

Terminal 2:

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173. Tests: `pytest tests`

## Local image generation
- Image generation runs locally on the CPU with Stable Diffusion Turbo. On Windows, install CPU PyTorch first with `pip install torch --index-url https://download.pytorch.org/whl/cpu`, then install `backend\requirements.txt`. The model downloads on first generation and is cached locally; no Hugging Face token or hosted inference credits are needed. The initial download requires internet and several GB of disk space. CPU generation can take a while. Set `ARTAI_IMAGE_MODEL` in `.env` to select another compatible Diffusers text-to-image model.
- Writing help: set `LLM_URL` to an OpenAI-compatible chat endpoint, e.g. Ollama `http://localhost:11434/v1/chat/completions`. Without it, the tools are unavailable.

## Architecture and data
React, Vite, Tailwind → FastAPI (`backend/main.py`) → SQLite (standard `sqlite3`) and image files in `backend/uploads`. Tables: users, sessions, works, likes, comments.

## Limitations and future work
No SQLAlchemy layer, saved posts, separate creator pages, prompt enhancement, recommendations or AI drawing help. No rate limiting; configure HTTPS and secure cookies before deploying. Screenshots: to be added.

## Publish to GitHub

    git init
    git add .
    git commit -m "ARTAI"
    git branch -M main
    git remote add origin https://github.com/YOUR_NAME/artai.git
    git push -u origin main
