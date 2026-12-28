#!/bin/sh
# Review: v2 against the new code, the deploy with running games, and the way back. In a container with the new code
# in /app and v2 (git archive origin/v2, with its own .env and the same vendor) in $V2.
V2=${V2:-/v2}; NEW=/app; T=$(mktemp -d)
O=http://127.0.0.1:8001; N=http://127.0.0.1:8002
up() { # dir port db
    (cd $1 && DB_DATABASE=$3 PHP_CLI_SERVER_WORKERS=2 exec php artisan serve --host=127.0.0.1 --port=$2 --no-reload >$T/$2.log 2>&1) & sleep 2
}
down() { pkill -f "127.0.0.1:$1"; pkill -f "port=$1"; sleep 1; }
mig() { (cd $1 && DB_DATABASE=$2 php artisan $3 --force --no-ansi 2>&1 | grep -v '^ *$'); }
rooms() { php -r '$d=new PDO("sqlite:'$1'"); foreach(["AAAA","CCCC","EEEE","GGGG"] as $c) $d->exec("insert into rooms(name,slug,code,created_at,updated_at) values(\"$c\",\"".strtolower($c)."\",\"$c\",datetime(),datetime())");'; }
dump() { php -r '$d=new PDO("sqlite:'$1'"); foreach(["rooms","rounds","answers","guesses","round_stats"] as $t) foreach($d->query("select * from $t order by id",PDO::FETCH_ASSOC) as $r){ foreach(["cards","game_round","second_ends_at","card_effects","boost","updated_at"] as $k) if($t!=="round_stats") unset($r[$k]); ksort($r); echo $t,json_encode($r),"\n";}' | md5sum; }
sql() { php -r '$d=new PDO("sqlite:'$1'"); $d->exec("pragma busy_timeout=5000"); foreach($d->query($argv[1],PDO::FETCH_NUM) as $r) echo implode(" ",$r),"\n";' "$2"; }

echo "== 6. cards off: the same requests to v2 and to the new code"
touch $T/a $T/b; mig $V2 $T/a migrate >/dev/null; mig $NEW $T/b migrate >/dev/null; rooms $T/a; rooms $T/b
up $V2 8001 $T/a; up $NEW 8002 $T/b
php $NEW/tests/Review/deploy.php same $O $N -
down 8002
echo "== 4. deploy in the middle of two rounds"
php $NEW/tests/Review/deploy.php before $O $N $T/s
sql $T/a "update rounds set players=null, ai_device=null, ai_claimed_at=null, ai_seen_at=null where id in (1,2) or id=(select max(id)-1 from rounds)" # as if from before the AI device
down 8001
echo "rows before: $(dump $T/a)"
mig $NEW $T/a migrate | tail -3
echo "rows after:  $(dump $T/a)"
up $NEW 8002 $T/a
php $NEW/tests/Review/deploy.php after $O $N $T/s
echo "== back to v2"
php $NEW/tests/Review/deploy.php cards $O $N -
R=$(sql $T/a "select max(id) from rounds")
sql $T/a "insert into hand_cards(room_id,game,player_id,card,state) select room_id,game,'ann','double','played' from rounds where id=$R"
sql $T/a "insert into card_plays(round_id,hand_card_id,player_id,card,cost) select $R,max(id),'ann','double',2 from hand_cards"
php $NEW/tests/Review/deploy.php finish $O $N $R
echo "round with Double on the new code: $(php $NEW/tests/Review/deploy.php show $N - $R)"
down 8002; echo "rows with cards: $(dump $T/a)"
up $V2 8001 $T/a
echo "the same, old image on the migrated database: $(php $NEW/tests/Review/deploy.php show $O - $R)"
php $NEW/tests/Review/deploy.php rolled $O $N $T/s
down 8001
echo "-- migrate:rollback in production:"; (cd $NEW && APP_ENV=production DB_DATABASE=$T/a php artisan migrate:rollback --step=2 --force --no-ansi 2>&1 | grep -v '^ *$')
echo "-- migrate:rollback as local:"; mig $NEW $T/a "migrate:rollback --step=2"
echo "rows rolled back: $(dump $T/a)"
up $V2 8001 $T/a
echo "v2 on the rolled back database: $(php $NEW/tests/Review/deploy.php show $O - $R)"
php $NEW/tests/Review/deploy.php rolled $O $N $T/s
down 8001
echo "-- migrated again:"; mig $NEW $T/a migrate | tail -2
up $NEW 8002 $T/a; echo "round with Double: $(php $NEW/tests/Review/deploy.php show $N - $R)"; down 8002
grep -h "ERROR" $V2/storage/logs/laravel.log $NEW/storage/logs/laravel.log 2>/dev/null | cut -c1-200 | sort | uniq -c | tail -5
