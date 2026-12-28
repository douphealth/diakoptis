# For a small computer that is always on at home. It must share the home network, see compose.yaml.
FROM node:26-alpine
WORKDIR /app
COPY package.json start.mjs NOTICE.md ./
COPY src ./src
COPY web ./web
RUN mkdir /data && chown node:node /data
USER node
ENV HOME_REMOTE_DATA=/data PHONE=1
VOLUME /data
CMD ["node", "src/server.mjs"]
