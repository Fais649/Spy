# syntax=docker/dockerfile:1

# Stage 1: PHP dependencies
FROM php:8.5-fpm-alpine AS vendor
RUN apk add --no-cache unzip
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /var/www/html
COPY composer.json composer.lock artisan ./
COPY app app/
COPY bootstrap bootstrap/
COPY config config/
COPY database database/
COPY public public/
COPY resources resources/
COPY routes routes/
RUN composer install --no-dev --optimize-autoloader --no-interaction --no-progress

# Stage 2: Frontend assets (PHP + Node.js for wayfinder route generation + Vite build)
FROM php:8.5-fpm-alpine AS frontend
RUN apk add --no-cache nodejs npm \
    && npm install -g bun \
    && node "$(npm root -g)/bun/install.js"
WORKDIR /build
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY --from=vendor /var/www/html/vendor ./vendor
COPY --from=vendor /var/www/html/artisan ./artisan
COPY --from=vendor /var/www/html/bootstrap ./bootstrap
COPY --from=vendor /var/www/html/config ./config
COPY . .
ARG VITE_APP_NAME
ARG VITE_REVERB_APP_KEY
ARG VITE_REVERB_HOST
ARG VITE_REVERB_PORT
ARG VITE_REVERB_SCHEME
RUN mkdir -p /build/storage/framework/views /build/storage/framework/cache /build/storage/framework/sessions /build/storage/logs \
    && VIEW_COMPILED_PATH=/build/storage/framework/views php artisan wayfinder:generate --with-form \
    && bun run build

# Stage 3: Production runtime (PHP-FPM + Nginx + Supervisor + Reverb + Queue)
FROM php:8.5-fpm-alpine
RUN apk add --no-cache nginx supervisor sqlite curl linux-headers \
    && docker-php-ext-install pcntl sockets \
    && apk del linux-headers
WORKDIR /var/www/html
# Reverb runs in this container (supervisord): PHP publishes events to it directly, not via the public host.
ENV REVERB_BROADCAST_HOST=127.0.0.1 REVERB_BROADCAST_PORT=8080 REVERB_BROADCAST_SCHEME=http
COPY --from=vendor /var/www/html/vendor ./vendor
COPY . .
COPY --from=frontend /build/public/build ./public/build
# The source may be checked out with a strict umask; php-fpm and nginx run as other users.
RUN chmod -R a+rX /var/www/html
RUN mkdir -p storage/framework/sessions storage/framework/views storage/framework/cache storage/framework/testing storage/logs bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache
COPY deploy/nginx/default.conf /etc/nginx/http.d/default.conf
COPY deploy/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY deploy/php.ini /usr/local/etc/php/conf.d/99-production.ini
COPY deploy/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
EXPOSE 80
ENTRYPOINT ["/entrypoint.sh"]
