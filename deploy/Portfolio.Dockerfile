ARG BASE_IMAGE=node:24-bookworm-slim
FROM ${BASE_IMAGE}
WORKDIR /app
COPY package.json .
COPY src/ src/
COPY drizzle/ drizzle/
COPY scripts/ scripts/
COPY hub/ hub/
RUN npm test && chmod -R a+rX /app
ENV BIND_ADDRESS=0.0.0.0 PORT=3824 DATA_DIR=/data HUB_MODE=1
USER 10001:10001
CMD ["node","scripts/start.mjs"]
