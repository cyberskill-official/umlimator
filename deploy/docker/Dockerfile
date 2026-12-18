# syntax=docker/dockerfile:1.7
# Air-Gapped Multi-Stage Dockerfile for @cyberskill/umlimator-hub (Zero External Dependencies)

FROM node:26.14.0-alpine AS builder
WORKDIR /build
COPY packages/hub/package.json packages/hub/README.md packages/hub/index.d.ts ./
COPY packages/hub/src ./src

FROM node:26.14.0-alpine AS runtime
LABEL org.opencontainers.image.title="umlimator-hub" \
      org.opencontainers.image.description="Air-Gapped Enterprise Architecture Hub for Umlimator" \
      org.opencontainers.image.vendor="CyberSkill" \
      org.opencontainers.image.source="https://github.com/cyberskill-official/umlimator"

ENV NODE_ENV=production \
    UMLIMATOR_OFFLINE=1 \
    PORT=8080 \
    HOST=0.0.0.0

RUN addgroup -g 10001 -S umlimator && \
    adduser -u 10001 -S -G umlimator -H -s /sbin/nologin umlimator

WORKDIR /app
# Owned by root and read-only to the runtime user: the app cannot rewrite its own code
COPY --from=builder /build /app

USER 10001:10001
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "import('node:http').then(({default:h})=>{const r=h.get('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz',res=>process.exit(res.statusCode===200?0:1));r.on('error',()=>process.exit(1));})"]

ENTRYPOINT ["node", "/app/src/cli.js"]
