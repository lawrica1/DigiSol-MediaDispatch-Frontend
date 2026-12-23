# syntax=docker/dockerfile:1.7
# Production image for the DigiSol MediaDispatch web app (Next.js standalone server).
#   docker build --target web -t mediadispatch-web:<tag> .
# The api, migrate and worker images are built from DigiSol-MediaDispatch-Backend (infra/prod).
# Behind an intercepting proxy, pass its CA as a build secret: --secret id=ca,src=/path/ca.crt (optional).

ARG NODE_IMAGE=node:26.15.0-trixie-slim
ARG UBUNTU_IMAGE=ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391

# ── build: install, compile every package, then cut a self-contained folder per app ──────────────────────────────
FROM ${NODE_IMAGE} AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 CI=1
WORKDIR /src
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; \
    npm install -g pnpm@12.28.0
COPY . .
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; \
    pnpm install --frozen-lockfile && pnpm turbo run build --filter=@md/web
RUN mkdir -p /out/web && cp -r apps/web/.next/standalone/. /out/web/ \
 && mkdir -p /out/web/apps/web/.next && cp -r apps/web/.next/static /out/web/apps/web/.next/static \
 && cp -r apps/web/public /out/web/apps/web/public

# ── runtime base: Ubuntu 24.04 LTS (same OS as the host and the worker) with current
#    security updates and the official Node.js build (checksum verified). No npm or corepack at run time. ─────────
FROM ${UBUNTU_IMAGE} AS runtime
ARG NODE_VERSION=26.15.0
ARG UBUNTU_MIRROR=
RUN if [ -n "$UBUNTU_MIRROR" ]; then sed -i "s#http://archive.ubuntu.com#http://$UBUNTU_MIRROR#; s#http://security.ubuntu.com#http://$UBUNTU_MIRROR#" /etc/apt/sources.list.d/ubuntu.sources; fi \
 && apt-get update && apt-get upgrade -y --no-install-recommends \
 && apt-get install -y --no-install-recommends ca-certificates curl xz-utils libatomic1 libstdc++6 \
 && rm -rf /var/lib/apt/lists/*
RUN --mount=type=secret,id=ca,required=false \
    CA=""; if [ -f /run/secrets/ca ]; then CA="--cacert /run/secrets/ca"; fi; \
    curl -fsSL $CA https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz -o /tmp/node.txz \
 && curl -fsSL $CA https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt -o /tmp/SHASUMS256.txt \
 && echo "$(grep " node-v${NODE_VERSION}-linux-x64.tar.xz\$" /tmp/SHASUMS256.txt | cut -d' ' -f1)  /tmp/node.txz" | sha256sum -c - \
 && tar -xJf /tmp/node.txz -C /usr/local --strip-components=1 --no-same-owner && rm /tmp/node.txz /tmp/SHASUMS256.txt \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
 && apt-get purge -y --auto-remove curl xz-utils && rm -rf /var/lib/apt/lists/* \
 && node -e "process.exit(process.versions.node === '${NODE_VERSION}' ? 0 : 1)" \
 && (userdel --remove ubuntu 2>/dev/null || true) && groupadd --gid 1000 node && useradd --uid 1000 --gid node --shell /usr/sbin/nologin --create-home node

# ── web (Next.js standalone server) ─────────────────────────────────────────────────────────────────────────────
FROM runtime AS web
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=node:node /out/web /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD node -e "fetch('http://127.0.0.1:3000/en/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
