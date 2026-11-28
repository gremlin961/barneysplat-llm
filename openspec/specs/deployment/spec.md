# deployment Specification

## Purpose
How the game is built, configured, and deployed: a multi-stage Docker image suitable for arm64 hosts (e.g., a Raspberry Pi 5) behind a Cloudflare tunnel.

## Requirements

### Requirement: Multi-stage image
The Dockerfile SHALL use a build stage (full deps, Vite frontend build) and a runtime stage (production deps only, server + built frontend), based on node:24-alpine, producing a linux/arm64 image.

#### Scenario: Image builds
- **WHEN** docker build runs from the repo root
- **THEN** it produces a linux/arm64 image with the frontend prebuilt

### Requirement: Runtime process
The container SHALL run a single node process with tsx as the TypeScript loader (node --import tsx server/index.ts) as the non-root node user, with clean signal handling.

#### Scenario: Container starts
- **WHEN** the container starts
- **THEN** one node process serves the API and frontend as the node user

### Requirement: Configuration
Runtime configuration SHALL come exclusively from environment variables: LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, PORT (default 3001). The image SHALL contain no secrets and no .env file.

#### Scenario: No secrets in image
- **WHEN** the image is inspected
- **THEN** no API key or .env file is present

### Requirement: Data volume
The container SHALL declare /app/data as a volume for persisted scores and custom events, writable by the node user.

#### Scenario: Scores survive replacement
- **WHEN** the container is replaced with a mounted data volume
- **THEN** previously submitted scores remain

### Requirement: Health check
The image SHALL include a HEALTHCHECK hitting /api/scores on the configured PORT.

#### Scenario: Healthy container
- **WHEN** the server is up
- **THEN** the health check passes against /api/scores

### Requirement: Static serving
The Express server SHALL serve the built frontend from web/dist relative to the working directory, so one process serves both API and UI on the same port.

#### Scenario: Single origin
- **WHEN** the root path is requested
- **THEN** the built frontend is served from the same port as the API

### Requirement: Registry publishing
Images SHALL be published to Docker Hub at gremlin961/barney-splat with both a semantic version tag and latest, built for linux/arm64.

#### Scenario: Publish a release
- **WHEN** a version is released
- **THEN** both version and latest tags are pushed for linux/arm64
