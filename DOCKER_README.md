# Docker Setup for PDF Editor

This project includes Docker configurations for both the Python backend (OCR service) and Next.js frontend.

## 🚀 Quick Start

### Prerequisites
- Docker installed ([Get Docker](https://docs.docker.com/get-docker/))
- Docker Compose installed (usually comes with Docker Desktop)
- `.env.local` file with your `GEMINI_API_KEY`

### Production Mode

Run both services in production mode:

```bash
# Build and start both services
docker-compose up --build

# Run in detached mode (background)
docker-compose up -d --build

# Stop services
docker-compose down

# View logs
docker-compose logs -f

# View logs for specific service
docker-compose logs -f frontend
docker-compose logs -f backend
```

Access the application:
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **Backend Health**: http://localhost:8000/api/health

### Development Mode

Run with hot-reloading for both services:

```bash
# Start development environment
docker-compose -f docker-compose.dev.yml up --build

# Run in detached mode
docker-compose -f docker-compose.dev.yml up -d --build

# Stop development environment
docker-compose -f docker-compose.dev.yml down
```

Development mode features:
- ✅ Hot-reloading for Next.js frontend
- ✅ Auto-restart for Python backend on code changes
- ✅ Volume mounting for live code updates
- ✅ No need to rebuild on code changes

## 📦 Individual Services

### Backend Only

```bash
# Build and run backend
cd backend
docker build -t pdf-editor-backend .
docker run -p 8000:8000 pdf-editor-backend

# With environment variables
docker run -p 8000:8000 -e PYTHONUNBUFFERED=1 pdf-editor-backend
```

### Frontend Only

```bash
# Build and run frontend
docker build -t pdf-editor-frontend .
docker run -p 3000:3000 --env-file .env.local pdf-editor-frontend
```

## 🔧 Configuration

### Environment Variables

Create a `.env.local` file in the root directory:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### Network Communication

Services communicate through Docker network:
- Backend is accessible to frontend at `http://backend:8000`
- Frontend uses `NEXT_PUBLIC_API_URL` for client-side requests
- Backend API is exposed on host at `http://localhost:8000`

### Ports

- **Frontend**: `3000` (external) → `3000` (container)
- **Backend**: `8000` (external) → `8000` (container)

## 🛠️ Useful Commands

```bash
# View running containers
docker-compose ps

# Restart a specific service
docker-compose restart frontend
docker-compose restart backend

# Rebuild a specific service
docker-compose up --build frontend

# Execute command in container
docker-compose exec frontend sh
docker-compose exec backend bash

# View resource usage
docker stats

# Clean up everything
docker-compose down -v --rmi all

# Remove unused Docker data
docker system prune -a
```

## 🐛 Troubleshooting

### Frontend can't connect to backend

**Issue**: `ERR_CONNECTION_REFUSED` or `Cannot connect to backend OCR`

**Solutions**:
1. Check if backend is running: `docker-compose ps`
2. Check backend health: `curl http://localhost:8000/api/health`
3. View backend logs: `docker-compose logs backend`
4. Ensure services are on same network

### Port already in use

**Issue**: `port is already allocated`

**Solution**:
```bash
# Find process using port 3000
lsof -ti:3000 | xargs kill -9

# Or change port in docker-compose.yml
ports:
  - "3001:3000"  # Use 3001 instead
```

### Module not found errors

**Issue**: Dependencies missing after code changes

**Solution**:
```bash
# Rebuild containers
docker-compose up --build

# Or rebuild specific service
docker-compose build frontend --no-cache
```

### Backend model loading takes long

**Issue**: First OCR request is slow

**Explanation**: DocTR model loads on first request (~2-5 seconds). Subsequent requests are fast.

**Solution**: Wait for startup, or add health check delay:
```yaml
healthcheck:
  start_period: 60s  # Increase if needed
```

## 📊 Production Deployment

### Build optimized images

```bash
# Build production images
docker-compose build

# Tag images for registry
docker tag pdf-editor-frontend:latest your-registry/pdf-editor-frontend:latest
docker tag pdf-editor-backend:latest your-registry/pdf-editor-backend:latest

# Push to registry
docker push your-registry/pdf-editor-frontend:latest
docker push your-registry/pdf-editor-backend:latest
```

### Environment-specific configs

Create `docker-compose.prod.yml` for production overrides:

```yaml
version: '3.8'
services:
  frontend:
    environment:
      - NODE_ENV=production
      - NEXT_PUBLIC_API_URL=https://api.yourdomain.com
    restart: always
  
  backend:
    restart: always
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 2G
```

Run with: `docker-compose -f docker-compose.yml -f docker-compose.prod.yml up`

## 🎯 Next Steps

1. **Set up CI/CD**: Automate Docker builds in GitHub Actions
2. **Add monitoring**: Integrate health checks with monitoring tools
3. **Configure reverse proxy**: Use Nginx/Traefik for production
4. **Optimize images**: Multi-stage builds are already implemented
5. **Add database**: Extend docker-compose.yml with PostgreSQL if needed

## 📝 Notes

- **Frontend Dockerfile** uses multi-stage builds for smaller image size
- **Backend Dockerfile** optimized for Python OCR dependencies
- **Development mode** uses volume mounting for live updates
- **Production mode** builds optimized, standalone images
- **Health checks** ensure backend is ready before frontend starts
