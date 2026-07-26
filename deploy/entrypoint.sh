#!/bin/sh
set -e

if [ ! -f .env ]; then
    cp .env.prod.example .env
fi

if grep -q "^APP_KEY=$" .env || ! grep -q "^APP_KEY=" .env; then
    php artisan key:generate --force --no-interaction
fi

mkdir -p storage/app/public storage/framework/sessions storage/framework/views storage/framework/cache storage/framework/testing storage/logs bootstrap/cache

chown -R www-data:www-data storage bootstrap/cache database 2>/dev/null || true
chmod -R 775 storage bootstrap/cache database

php artisan storage:link --no-interaction --force 2>/dev/null || true
php artisan optimize:clear --no-interaction 2>/dev/null || true
php artisan optimize --no-interaction 2>/dev/null || true
php artisan migrate --force --no-interaction 2>/dev/null || true

exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
