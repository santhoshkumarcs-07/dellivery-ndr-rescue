FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json server.mjs workflow.mjs accounts.mjs tms.mjs agent.mjs ./
COPY public/ ./public/
RUN mkdir /data && chown node:node /data
USER node
ENV DB_PATH=/data/rescue.sqlite PORT=3000 COOKIE_SECURE=true
EXPOSE 3000
CMD ["node","server.mjs"]
