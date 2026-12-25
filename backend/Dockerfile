FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node . .
RUN mkdir -p /app/reports/unit && chown -R node:node /app/reports
USER node
EXPOSE 5000
CMD ["node", "service-server.js"]
