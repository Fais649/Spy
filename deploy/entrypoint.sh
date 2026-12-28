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

# A first start creates the database file as root below: the web server needs to write to it. An existing one stays as it is.
db=${DB_DATABASE:-$(sed -n 's/^DB_DATABASE=//p' .env)}
[ -e "$db" ] && db=

# Without the right tables every game would fail: do not start, and say why. Nothing to migrate is fine.
if ! php artisan migrate --force --no-interaction; then
    echo "ERROR: the database migration failed (see above). The app does not start, so that no game runs on a half-updated database." >&2
    exit 1
fi
if [ -n "$db" ] && [ -f "$db" ]; then
    chown www-data:www-data "$(dirname "$db")" "$db"*
fi

exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
