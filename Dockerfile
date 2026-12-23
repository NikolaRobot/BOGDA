FROM python:3.13-alpine AS site
WORKDIR /src
COPY build.py prepare_site.py ./
COPY web web/
COPY design design/
COPY landing landing/
COPY src src/
COPY server/balance.mjs server/
ARG FAMILY_HOST
RUN mkdir -p mobile/assets && python build.py && python prepare_site.py /public && \
    python -c 'import json,os,pathlib; pathlib.Path("/public/config.js").write_text("window.BOGDA_FAMILY_ORIGIN = "+json.dumps("https://"+os.environ["FAMILY_HOST"])+"\n")'

FROM node:24-bookworm-slim AS family
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force && install -d -m 700 -o node -g node /var/lib/bogda
COPY server/ ./
COPY deploy/probe.cjs deploy/restore.cjs ./
COPY --from=site /public/app/ /app/web/
USER node
CMD ["node","app.mjs"]

FROM caddy:2-alpine AS edge
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=site /public/ /srv/bogda/
RUN rm -f /srv/bogda/_headers
