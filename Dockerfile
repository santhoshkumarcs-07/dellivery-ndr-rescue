FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY tsconfig.json ./
COPY packages/ ./packages/
COPY db/schema.sql ./db/schema.sql
COPY server/ ./server/
COPY web/ ./web/
RUN npm run build
ENV PORT=3000 COOKIE_SECURE=true LOCAL_DEMO=false
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm","start"]
