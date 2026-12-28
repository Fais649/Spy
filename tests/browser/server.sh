#!/bin/bash
# server.sh <image> : the test copy of Spy (own DB volume, own Reverb) at http://spy-test on network spytest
docker network create spytest >/dev/null 2>&1; docker rm -f spy-test >/dev/null 2>&1
docker run -d --name spy-test --network spytest --memory 512m --cpus 1 --env-file ~/lab/spy/.env \
 -e APP_NAME=Spy -e APP_ENV=production -e APP_DEBUG=false -e APP_URL=http://spy-test -e LOG_CHANNEL=stderr -e LOG_LEVEL=warning \
 -e DB_CONNECTION=sqlite -e DB_DATABASE=/var/lib/spy-db/database.sqlite -e DB_FOREIGN_KEYS=true -e SESSION_DRIVER=database -e SESSION_SECURE_COOKIE=false -e SESSION_DOMAIN=null \
 -e CACHE_STORE=file -e QUEUE_CONNECTION=database -e BROADCAST_CONNECTION=reverb -e REVERB_HOST=127.0.0.1 -e REVERB_PORT=8080 -e REVERB_SCHEME=http \
 -e REVERB_SERVER_HOST=127.0.0.1 -e REVERB_SERVER_PORT=8080 -e REVERB_APP_RATE_LIMITING_ENABLED=true -e REVERB_APP_RATE_LIMIT_MAX_ATTEMPTS=600 \
 $EXTRA -v spy-test-db:/var/lib/spy-db "${1:-spy:phones}" >/dev/null
sleep 10; docker exec spy-test sh -c 'chown -R www-data:www-data /var/lib/spy-db'; docker exec spy-test curl -s -o /dev/null -w "spy-test %{http_code}\n" http://127.0.0.1/
