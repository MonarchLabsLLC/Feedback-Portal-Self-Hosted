FROM node:24.18.0-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates openssl && rm -rf /var/lib/apt/lists/*
RUN npm install -g npm@11.16.0 pnpm@10.33.2
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_PORTAL_NAME="Feedback Portal"
ARG PORTAL_PUBLIC_ORIGIN="https://feedback.example.com"
ARG FEEDBACK_AGENT_ENABLED="false"
ENV NEXT_PUBLIC_PORTAL_NAME=${NEXT_PUBLIC_PORTAL_NAME}
ENV FEEDBACK_AGENT_ENABLED=${FEEDBACK_AGENT_ENABLED}
ENV FEEDBACK_AGENT_SIDECAR_INTERNAL_URL="http://127.0.0.1:8100"
RUN DATABASE_URL="postgresql://build_only:unused@127.0.0.1:5432/build_only" npm run build
WORKDIR /app/agent-native
RUN pnpm install --frozen-lockfile
# Synthetic build-only values. Runtime secrets come exclusively from private env.
RUN AGENT_NATIVE_DATABASE_URL="postgresql://build_only:unused@127.0.0.1:5432/build_only_agent" \
    BETTER_AUTH_SECRET="synthetic-build-only-framework-secret-not-for-runtime" \
    FEEDBACK_AGENT_BRIDGE_SECRET="synthetic-build-only-bridge-secret-not-for-runtime" \
    FEEDBACK_AGENT_SESSION_SECRET="synthetic-build-only-session-secret-not-for-runtime" \
    FEEDBACK_PORTAL_INTERNAL_URL="http://127.0.0.1:3000" \
    FEEDBACK_AGENT_HOST_ORIGIN="${PORTAL_PUBLIC_ORIGIN}" \
    VITE_FEEDBACK_AGENT_HOST_ORIGIN="${PORTAL_PUBLIC_ORIGIN}" \
    pnpm build

FROM node:24.18.0-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=node:node /app /app
ENV NODE_ENV=production
ENV PORTAL_BIND_HOST=0.0.0.0
USER node
EXPOSE 3000
CMD ["npm", "run", "start:full"]
