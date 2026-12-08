FROM node:26-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends rsync sshpass openssh-client \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .

CMD ["node", "--test", "--test-concurrency=1", "tests/e2e/*.e2e.js"]
