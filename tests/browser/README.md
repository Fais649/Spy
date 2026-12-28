# Browser tests (Playwright in Docker)

Not part of CI. Each script says at the top how many browsers it opens and refuses to start when that is more than
`MAX_BROWSERS` (default 3). **Never raise it on the lab** (Fais, 2026-12-28: six WebKit browsers filled it; a guard
there stops Playwright containers). Use a machine with room (ryzen) and `MAX_BROWSERS=9`.

- `server.sh <image>`: a test copy of Spy (`spy-test`, own DB volume `spy-test-db`) on network `spytest`; reads the Reverb/app keys from `~/lab/spy/.env`; extra env via `EXTRA="-e ..."`. Remove it afterwards: `docker rm -f spy-test; docker volume rm spy-test-db`.
- `run.sh <script>`: one Playwright container against `spy-test`. `runlive.sh <script>`: against https://spy.punk.systems (always with `TOKEN` = the test token, so rounds are marked as tests; delete the test room afterwards).
- `PW_MODULES`: a folder with `playwright-core` (default: the lab's npx cache).

| script | browsers | what |
|---|---|---|
| `game.mjs` | 5 | full games (`MODES=auto,one,all TARGET=3`): same order everywhere, reload, late joiner, reduced motion, word counter (`LIMIT`), shots |
| `leave.mjs` | 4 | `CASE=host\|hostlate\|hostonly\|comp\|writing`: somebody leaves in the Nobody-asks question phase or while the AI writes |
| `fly.mjs` | 8 | reveal paused frame by frame: no flying orb under an answer box, desktop and phone, up and down (`NOFIX=1` switches the safety rule off) |
| `seats.mjs` | 9 | live, test-marked: 8 join (umlaut, Arabic), the 9th is refused, one leaves, the 9th gets in, one round to the reveal |
| `stats.mjs` | 2 | /stats: refused without the password, numbers, phone and desktop, brake on wrong tries (`PASS`) |
