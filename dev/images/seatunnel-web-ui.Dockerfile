FROM node:24-alpine AS build
WORKDIR /src
ENV HUSKY=0
COPY .npmrc package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /src/dist/ /usr/share/nginx/html/
