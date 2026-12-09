# Stage 1: Build the React client bundle
FROM node:20-alpine AS client-builder

WORKDIR /app

COPY client/package.json client/package-lock.json ./
RUN npm ci

COPY client/ .

ARG REACT_APP_API_URL=/api
ARG REACT_APP_PUBLIC_FOLDER=/images/
ARG REACT_APP_GOOGLE_CLIENT_ID=""
ARG REACT_APP_IMAGEKIT_PUBLIC_KEY=""
ARG REACT_APP_LOG_LEVEL=info

ENV REACT_APP_API_URL=$REACT_APP_API_URL
ENV REACT_APP_PUBLIC_FOLDER=$REACT_APP_PUBLIC_FOLDER
ENV REACT_APP_GOOGLE_CLIENT_ID=$REACT_APP_GOOGLE_CLIENT_ID
ENV REACT_APP_IMAGEKIT_PUBLIC_KEY=$REACT_APP_IMAGEKIT_PUBLIC_KEY
ENV REACT_APP_LOG_LEVEL=$REACT_APP_LOG_LEVEL

RUN npm run build

# Stage 2: Central Nginx serving client static files and reverse-proxying server
FROM nginx:1.27-alpine AS runner

COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=client-builder /app/build /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/nginx-health >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
