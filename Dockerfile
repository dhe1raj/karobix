# KAROBIX production image: Bun server + built React app + SQLite data in /data.
# Build:  docker build -t karobix .
# Run:    docker run -p 3000:3000 -v karobix-data:/data -e DEMO_MODE=true karobix

FROM oven/bun:1 AS build
WORKDIR /app

# Install dependencies from the lockfile.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Build the frontend into dist/.
COPY . .
RUN bun run build

FROM oven/bun:1
WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV ONEPOS_DB=/data/onepos.db

COPY --from=build /app/package.json /app/bun.lock ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/dist ./dist

# /data is the kept folder. Hosts that support volumes (or kept folders) persist the SQLite database there.
RUN mkdir -p /data
VOLUME ["/data"]

EXPOSE 3000
CMD ["bun", "run", "server/index.ts"]
