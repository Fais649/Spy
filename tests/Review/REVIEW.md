# Review of the server part of the Spy cards

Reviewed: `origin/v2...d6e36ec` in `app/ config/ routes/ database/ tests/`, on 2026-12-28. No application code was changed.

**In short: two things must be fixed before live.** Gag does nothing if its player has already written (M1), and a hand-made round shows the AI's answer to the player who opened it, before the reveal (S1). The basis is sound: in 25 repeats of each parallel case on SQLite, no card, energy or point was used twice. The migrations keep all data, and with cards off the game answers as v2 does.

Every test says what *should* hold, so a failing test is an open finding. Tests marked `(holds)` pass.

```sh
vendor/bin/pest tests/Review                                    # not part of the normal suite
php tests/Review/parallel.php http://127.0.0.1:8000 25          # against `artisan serve` with several workers, never a real game
php tests/Review/timing.php http://127.0.0.1:8000 90
V2=<folder with v2> sh tests/Review/deploy.sh                   # v2 against new code, deploy and way back
```

## Findings

### Must be fixed before live

1. **M1: a Gag played after its player has written does nothing.** The player pays the card and 2 energy, the target writes as they like, and the reveal wrongly says that a Mirror sent it back. `markLate()` marks the Gag as late if its *player* has written, without asking whether it bounced. `app/Game/Cards/CardTable.php:192`, `app/Game/Cards/Resolver.php:114`. Test `M1`.
2. **S1: the player who opens the round can read the AI's answer before the reveal.** They send `POST /rooms/{code}/rounds` with `"AI"` among `players`, then play Peek on the target `AI`. The look of Swap does it too, for free. The reply has the AI's text. Everybody can open a round (M12). `app/Http/Controllers/RoundController.php:67` (no check of the names), `CardTable.php:601` (`ownWords`). Tests `S1`, `S1b`.

### Should be fixed

3. **S2: the numbers of my own plays tell me that a Shield or Mirror worked.** After an attack I play Second guess: the ids are 2 apart instead of 1, so I know before the reveal that the target had a defence. Second guess can be taken back, so the check is free. `CardTable.php:405` (`id` in `played`). Test `S2`.
4. **S3: the gagged player sees who did it.** The same reply that brings the Gag shows whose number of played cards went up. `CardTable.php:411` (`counts`). Test `S3`.
5. **S4: Swap and Peek tell who has Disguise.** The text comes back as `null` only for a disguised player. With Swap this costs nothing and the card stays. `CardTable.php:601`, `:162`, `:138`. Tests `S4`, `S4b`.
6. **M4: a round opened twice gives everybody a second draw and one more energy.** Two requests at once made two rounds in 25 of 25 tries. The page has no brake on a double tap on "Send question" (read in the code, not tried in a browser). `RoundController.php:79-99`. Test `M4`, `parallel.php` "M4".
7. **M7: a Gag and the answer at the same moment.** The long answer is accepted and the Gag is spent, but the reveal lists the player as gagged. 4 of 25 real parallel tries. `RoundController.php:141` checks before the transaction at `:148`. Test `M7`, `parallel.php` "M7".
8. **M8: Disguise taken back while the empty answer is on its way.** An empty answer stands in the vote and is surely human. 5 of 25 real parallel tries. `RoundController.php:137`, same cause as M7. Test `M8`, `parallel.php` "M8".
9. **M3: a full hand loses the drawn card although a Shield or Mirror has just made room.** Without a choice the new card is thrown away; with a choice the player must still drop one. `CardTable.php:117` and `:272`. Test `M3`.
10. **S6 and S7: others can send the answer of the AI (same on v2, checked there).** Whoever opens the round may name their own device, write the AI's answer and then vote for it (S6). After 45 s any player of the round gets the job, even while the chosen device is alive (S7). `RoundController.php:75`, `app/Models/Round.php:105`. Tests `S6`, `S7`.
11. **M11 and M12: strangers can act in a round (same on v2, checked there).** Anybody with a signed id can report players absent, close the answers or open a round in any room. With cards this also deals cards and raises the energy. `RoundController.php:61`, `:169`, `:224`. Tests `M11`, `M12`.
12. **I2: one answer that is not valid UTF-8 breaks the round for everybody (same on v2, checked there).** A form request with `text=bad%FF%FEtext` is stored; from the reveal on every reply is an error 500, also `/rooms/{code}/round`. A new round gets the room out of it. `RoundController.php:123`. Test `I2`.

### Small

13. **M2: several Pickpockets on one player can give an error 500 at the close.** The rules and the database disagree on which card of a full hand is the oldest. 9 of 40 tries in a very rare setup (4 players, Mirror, last place with a full hand). The next poll draws a new random card, so the round closes later. `CardTable.php:317-322`, `Resolver.php:494`. Test `M2`.
14. **S5: my own Shield stopping my card tells me that the target had a Mirror.** `CardTable.php:404`. Test `S5`.
15. **M9: with `defence_automatic` off,** a gagged player plays Shield, writes a long answer and takes the Shield back. `CardTable.php:590`. Test `M9`.
16. **M10: a player who reports themselves absent after writing cannot be hit but still plays cards.** They lose their vote. `CardTable.php:560`. Test `M10`.
17. **M5 and M6: a round that was given up** keeps the cards played in it, and still takes cards while a newer round is open. `CardTable.php:515`, `:523`. Tests `M5`, `M6`.
18. **M13: a vote that arrives in the instant the round closes on time** is answered with 200 and shown in the result, but gives no point. `RoundController.php:209-211`. Test `M13` (made with an injected request, not seen in the parallel runs).
19. **I3: numbers outside `config/cards.php`.** `last_place_keep` is never read (the test sets 2 and one card stays). The 2 points and the -1 of Double are fixed in `Resolver.php:432`, `:440` and `Words.php:59`. Test `I3`.
20. **I4: the result can be too big for Reverb (10,000 bytes).** With 8 players, three cards each and 144 Arabic letters per answer it has 16,799 bytes; without cards 10,280. Reverb then refuses it ("Payload too large", tried), and the pages get the result only with their next poll (every 2.5 s). 180 Latin letters fit. `app/Events/RoundClosed.php:31`. Test `I4`.
21. **Two votes of one player at the same moment** give an error 500 for one of them (8 in 25 rounds with every vote sent twice). The vote counts once. The code is the same on v2. `RoundController.php:211`. `parallel.php` "last votes".

## Suspicions (not proven)

- **Time of a reply.** Attack on a player without defence: median 64.3 ms; with Shield 58.5 ms; with Mirror and own Shield 68.2 ms (90 each, in mixed order). One reply tells them apart in 54 % and 57 % of cases, and 50 % is chance. The machine was very busy (load 22), so a small difference could be hidden. Missing: a measurement on a quiet machine.
- **Disguise after somebody leaves.** The minimum of 4 counts who was there when the round opened, so with one gone it can be played by 3. Missing: a decision whether that is meant.
- **Second guess window.** Everybody sees that the round waits and for how long, so all know that somebody holds the card. Missing: a decision whether that is meant.
- **A failed migration would stay unnoticed.** `deploy/entrypoint.sh` hides errors of `migrate` and starts anyway; new games would then fail on the missing column `rooms.cards`. Missing: a try with a failing migration. Check `migrate:status` after the deploy.

## What was checked, per question

1. **Learning too early.** Fine: other players' replies are the same whatever the hands, plays and defences are, apart from the number of cards played (`S8`); the stolen card stays between the two (`S9`); vote counts go only to the holder of Second guess; page props have only rules; the websocket events carry no cards, and no whisper sends any (read in the code). Anybody may subscribe to a room's channel, as on v2. Not checked: a real browser, and a recording of the websocket.
2. **Twice or lost.** Fine in 25 of 25 repeats each, with 8 workers on SQLite in WAL mode with the settings of `config/database.php`, which is what `.env.prod.example` names for the live game: same card 12 times at once, more cards than energy, take back and play, two Disguises, three attacks on one Shield, both drawn cards chosen, closing while cards are played, last votes with a late Double, Second guess used twice. Reconnecting and an AI that never answers are covered by the builder's tests, which pass. Not checked: php-fpm (the runs used `artisan serve`), and the settings on the live server itself.
3. **Acting for others, wrong input.** Fine: foreign cards, plays and rounds are refused, a closed round takes nothing, forged signatures get 401. 18 odd values in every field of the card, vote, answer and room calls gave no error 500 (`I1`); the exception is I2. For other rooms and strangers see M11 and M12.
4. **Deploy.** Fine: a round in writing and one in the vote, some without `players` and AI device, were played to the end on the new code with requests of the old page; 9 closed rounds kept result and totals; all old columns were the same before and after. Old pages are asked to reload (page version 3 to 4, read in the code). The rollback works and keeps old data, but Laravel forbids `migrate:rollback` in production. It is not needed: v2 runs on the migrated database. Going back changes the totals of games with cards (Double: 2 points became 1), and a rollback deletes the card effects for good. Not checked: a copy of the live database.
5. **The six decisions.** They hold with both settings of each switch, except Gag (M1, M7) and Shield by hand (M9). Fixed numbers: I3. The builder's tests cover each other setting, and I read them and ran them. Peek costs 2 and is rare. The bonus for the last place holds; the threshold of 70 % was left out, as agreed.
6. **Cards off.** 91 requests per mode, wrong ones included, to v2 and the new code: the same replies except one error text (no `text` field at all: "must be present" instead of "is required"), and the new field `cards` with `false` or `null`. The normal suite passes (158 passed, 3 skipped).
