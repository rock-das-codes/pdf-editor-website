# 🚀 Quick Start Guide - Docker Setup

Get your PDF Editor up and running in minutes with Docker!

## ⚡ Fastest Way to Start

### Step 1: Clone and Setup Environment

```bash
# Copy environment template
cp .env.example .env.local

# Edit .env.local and add your Gemini API key
# GEMINI_API_KEY=your_actual_key_here
```

### Step 2: Start Everything

**Production Mode (recommended):**
```bash
docker-compose up --build
```

**Development Mode (with hot-reload):**
```bash
docker-compose -f docker-compose.dev.yml up --build
```

### Step 3: Access the Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **Health Check**: http://localhost:8000/api/health

That's it! 🎉

---

## 📋 What's Running?

When you run `docker-compose up`, two services start:

1. **Frontend** (Next.js)
   - Port: 3000
   - PDF Editor UI with Gemini OCR

2. **Backend** (Python FastAPI)
   - Port: 8000
   - DocTR OCR processing
   - Free, local OCR alternative

---

## 🎯 Using the Application

1. **Upload a PDF** at http://localhost:3000/edit-pdf

2. **Choose OCR Provider:**
   - Click ⚙️ Settings next to "Run OCR"
   - Select **Gemini AI** (cloud, requires API key) or **Backend DocTR** (free, local)

3. **Extract & Edit Text:**
   - Click "Run OCR" to extract text
   - Click Edit icon (✏️) and click any text box to edit
   - Changes appear in real-time

4. **Export Edited PDF:**
   - Click "Export PDF" to download
   - Only your edits appear (clean, no duplicates)

---

## 🛠️ Common Commands

```bash
# Start in background
docker-compose up -d

# Stop everything
docker-compose down

# View logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f frontend
docker-compose logs -f backend

# Restart a service
docker-compose restart backend

# Rebuild after code changes
docker-compose up --build

# Clean everything (including volumes)
docker-compose down -v
```

---

## 🔧 Troubleshooting

### Frontend can't connect to backend?

**Check backend status:**
```bash
curl http://localhost:8000/api/health
```

**View backend logs:**
```bash
docker-compose logs backend
```

**Restart backend:**
```bash
docker-compose restart backend
```

### Port already in use?

**Kill existing process:**
```bash
# macOS/Linux
lsof -ti:3000 | xargs kill -9
lsof -ti:8000 | xargs kill -9

# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F
```

**Or change port in docker-compose.yml:**
```yaml
services:
  frontend:
    ports:
      - "3001:3000"  # Use different port
```

### Backend OCR is slow?

**First request is slow** (~5-10 seconds) because the DocTR model loads on startup. Subsequent requests are fast (<2 seconds).

### Module not found errors?

```bash
# Rebuild with no cache
docker-compose build --no-cache
docker-compose up
```

---

## 🌟 Development Tips

### Hot Reload Mode

Use development docker-compose for instant code updates:

```bash
docker-compose -f docker-compose.dev.yml up
```

Changes to code automatically reload without rebuilding!

### Check Container Status

```bash
# List running containers
docker-compose ps

# View resource usage
docker stats

# Execute commands inside container
docker-compose exec frontend sh
docker-compose exec backend bash
```

### Environment Variables

Create different env files for different environments:

- `.env.local` - Local development
- `.env.production` - Production
- `.env.test` - Testing

Load specific env file:
```bash
docker-compose --env-file .env.production up
```

---

## 📦 What's Included?

### Docker Files Created

- `Dockerfile` - Frontend (Next.js multi-stage build)
- `backend/Dockerfile` - Backend (Python with DocTR)
- `docker-compose.yml` - Production orchestration
- `docker-compose.dev.yml` - Development with hot-reload
- `.dockerignore` - Exclude unnecessary files
- `backend/.dockerignore` - Backend exclusions

### Features

✅ Multi-stage builds for smaller images  
✅ Health checks for backend readiness  
✅ Hot-reload in development mode  
✅ Optimized layer caching  
✅ Docker networking between services  
✅ Volume mounting for development  
✅ Production-ready configuration  

---

## 🚀 Production Deployment

### Build Production Images

```bash
docker-compose build
```

### Tag and Push to Registry

```bash
# Tag images
docker tag pdf-editor-frontend:latest your-registry/pdf-editor-frontend:latest
docker tag pdf-editor-backend:latest your-registry/pdf-editor-backend:latest

# Push to registry
docker push your-registry/pdf-editor-frontend:latest
docker push your-registry/pdf-editor-backend:latest
```

### Deploy to Server

```bash
# On your server
docker pull your-registry/pdf-editor-frontend:latest
docker pull your-registry/pdf-editor-backend:latest

docker-compose up -d
```

---

## 📚 More Information

- **Full Docker documentation**: See `DOCKER_README.md`
- **OCR documentation**: See `README_OCR.md`
- **Project README**: See `README.md`

---

## 🎉 Success Checklist

- [ ] Copied `.env.example` to `.env.local`
- [ ] Added `GEMINI_API_KEY` to `.env.local`
- [ ] Ran `docker-compose up --build`
- [ ] Accessed http://localhost:3000
- [ ] Checked backend health at http://localhost:8000/api/health
- [ ] Uploaded a PDF and tested OCR
- [ ] Edited text and exported PDF

If all checked ✅, you're ready to go!

---

## 💡 Need Help?

**Backend not starting?**
- Check `docker-compose logs backend`
- Ensure port 8000 is free
- Backend takes ~30 seconds for first startup (DocTR model loading)

**Frontend errors?**
- Check `docker-compose logs frontend`
- Ensure port 3000 is free
- Verify `.env.local` exists with GEMINI_API_KEY

**OCR not working?**
- For Gemini: Check API key is valid
- For Backend: Ensure backend container is running (`docker-compose ps`)
- Check provider in Settings (⚙️ button)

Still stuck? Check the detailed troubleshooting in `DOCKER_README.md`
