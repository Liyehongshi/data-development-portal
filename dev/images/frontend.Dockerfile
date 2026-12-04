FROM node:24-alpine AS build
WORKDIR /src
COPY RuoYi-Cloud-Vue3/package.json RuoYi-Cloud-Vue3/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY RuoYi-Cloud-Vue3/ ./
RUN npm run build:prod

FROM nginx:stable-alpine
COPY --from=build /src/dist/ /usr/share/nginx/html/
COPY dev/images/frontend.conf /etc/nginx/conf.d/default.conf
