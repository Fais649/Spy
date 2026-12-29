import { getGuest } from './api';
import { game as gameStore } from '../stores/GameStore.svelte';

// The room's messages between the devices. Since 2026-12-26 they all travel over the websocket presence
// channel (Reverb whispers), never over direct WebRTC links: phones on mobile data often could not open one,
// and messages to them were lost without a word. Whispers are not guaranteed either, so what matters for a
// round (question, answers, votes, result) is also fetched from the server (see GameStore.syncFromServer).
// The name and the `rtc` export stay so the rest of the game did not have to change.

/** A player whose socket dropped (screen lock, network) stays in the room this long before counting as gone. */
const LEAVE_GRACE_MS = 20_000;

export class WebRTCService {
    private channel: any = null;
    private roomId: number | string | null = null;
    private leaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private stateTimer: ReturnType<typeof setTimeout> | null = null;
    private boundConnection = false;
    stateHeard = false;
    /** Who the presence channel says is connected (or dropped less than 20 s ago). */
    members = new Set<string>();

    joinSignalingChannel(roomId: number | string) {
        this.roomId = roomId;
        const name = gameStore.localPlayer.name;
        const headers = window.Echo?.options?.auth?.headers;
        if (headers) {
            if (name) headers['X-Display-Name'] = encodeURIComponent(name);
            const guest = getGuest();
            headers['X-Guest-ID'] = guest.id;
            headers['X-Guest-Sig'] = guest.sig;
        }

        this.channel = window.Echo.join(`room.${roomId}`);

        // A full room: the server refuses the channel (also after a reconnect, when my seat went to somebody else).
        this.channel.error((e: { status?: number }) => {
            if (e?.status === 403) gameStore.shutOut();
        });

        this.channel.here((users: Array<{ id: string; name: string }>) => {
            const alone =
                users.filter((u) => u.id !== gameStore.localPlayer.id)
                    .length === 0;
            // Host on arrival only in an empty room; otherwise the current host's SYNC_STATE says who hosts.
            if (alone) gameStore.localPlayer.isHost = true;
            users.forEach((user) => {
                this.members.add(user.id);
                this.cancelLeave(user.id);
                if (user.id === gameStore.localPlayer.id) {
                    gameStore.named(user.name);
                    return;
                }
                gameStore.addPlayer({
                    id: user.id,
                    name: user.name,
                    isHost: false,
                    score: 0,
                    modelReady: false,
                });
            });
            if (!alone) {
                this.introduce();
                this.askForState();
            }
            gameStore.arrived(alone);
        });

        // Sent by the server (RoundController): who guessed (never what), and the closed round.
        this.channel.listen(
            '.guess-made',
            (e: { round_id: number; voter_id: string }) =>
                gameStore.onGuessMade(e),
        );
        this.channel.listen('.round-closed', (result: any) =>
            gameStore.applyResult(result),
        );

        this.channel.joining((user: { id: string; name: string }) => {
            this.members.add(user.id);
            const back = this.cancelLeave(user.id);
            gameStore.addPlayer({
                id: user.id,
                name: user.name,
                isHost: false,
                score: 0,
                modelReady: false,
            });
            // Tell the newcomer who I am; the host also tells where the game stands.
            this.introduce(user.id);
            if (gameStore.localPlayer.isHost)
                this.sendToPeer(user.id, 'SYNC_STATE', gameStore.getSnapshot());
            if (back) gameStore.playerBack(user.id);
        });

        this.channel.leaving((user: { id: string; name: string }) => {
            // Phones drop the socket whenever the screen locks: wait before the player counts as gone.
            this.cancelLeave(user.id);
            gameStore.playerAway(user.id, true);
            this.leaveTimers.set(
                user.id,
                setTimeout(() => {
                    this.leaveTimers.delete(user.id);
                    this.members.delete(user.id);
                    gameStore.removePlayer(user.id);
                }, LEAVE_GRACE_MS),
            );
        });

        this.channel.listenForWhisper(
            'game',
            (payload: {
                type: string;
                data: any;
                senderId: string;
                targetId?: string;
            }) => {
                if (!payload || payload.senderId === gameStore.localPlayer.id)
                    return;
                if (
                    payload.targetId &&
                    payload.targetId !== gameStore.localPlayer.id
                )
                    return;
                this.cancelLeave(payload.senderId);
                gameStore.handlePeerMessage(payload);
            },
        );

        // Pages from before 2026-12-26 send model-ready as a whisper; they also need a reload (see GameStore.oldPages).
        this.channel.listenForWhisper(
            'model-ready',
            (payload: { senderId: string }) => {
                gameStore.handlePeerMessage({
                    type: 'MODEL_READY',
                    data: payload ?? {},
                    senderId: payload?.senderId,
                });
            },
        );
        this.channel.listenForWhisper(
            'signal',
            (payload: { senderId: string }) => {
                if (payload?.senderId) gameStore.markOldPage(payload.senderId);
            },
        );

        this.bindConnection();
    }

    /** After the websocket comes back (screen lock, network), catch up: presence, the host's state, the server's round. */
    private bindConnection() {
        if (this.boundConnection) return;
        this.boundConnection = true;
        const pusher = window.Echo?.connector?.pusher;
        pusher?.connection?.bind(
            'state_change',
            (s: { previous: string; current: string }) => {
                if (
                    s.current === 'connected' &&
                    s.previous !== 'connected' &&
                    this.channel
                )
                    this.resync();
            },
        );
        // Back from a locked screen or a dead network: reconnect at once instead of waiting for the next retry.
        const wake = () => {
            if (!this.channel) return;
            const state = pusher?.connection?.state;
            if (state && state !== 'connected' && state !== 'connecting')
                pusher.connect();
            this.resync();
        };
        document.addEventListener(
            'visibilitychange',
            () => document.visibilityState === 'visible' && wake(),
        );
        window.addEventListener('online', wake);
        window.addEventListener(
            'pageshow',
            (e) => (e as PageTransitionEvent).persisted && wake(),
        );
    }

    resync() {
        this.introduce();
        if (!gameStore.localPlayer.isHost) this.askForState();
        gameStore.syncFromServer();
    }

    /** My player card and model state, to everybody or to one device. */
    introduce(targetId?: string) {
        const send = (type: string, data: any) =>
            targetId
                ? this.sendToPeer(targetId, type, data)
                : this.broadcast(type, data);
        send('SYNC_PLAYER', JSON.parse(JSON.stringify(gameStore.localPlayer)));
        const model = gameStore.modelStateMessage();
        send(model.type, model.data);
    }

    /** Ask the room where the game stands; again after 2 s if nobody answered. */
    askForState() {
        this.stateHeard = false;
        if (this.stateTimer) clearTimeout(this.stateTimer);
        this.broadcast('STATE_PLEASE', {});
        this.stateTimer = setTimeout(() => {
            if (!this.stateHeard && this.channel)
                this.broadcast('STATE_PLEASE', {});
        }, 2000);
    }

    private cancelLeave(id: string): boolean {
        const t = this.leaveTimers.get(id);
        if (!t) return false;
        clearTimeout(t);
        this.leaveTimers.delete(id);
        return true;
    }

    private send(payload: {
        type: string;
        data: any;
        senderId: string;
        targetId?: string;
    }) {
        if (!this.channel) return;
        try {
            this.channel.whisper('game', payload);
        } catch (err) {
            console.error('[rtc] whisper failed', err);
        }
    }

    broadcast(type: string, data: any) {
        this.send({ type, data, senderId: gameStore.localPlayer.id });
    }

    sendToPeer(peerId: string, type: string, data: any) {
        this.send({
            type,
            data,
            senderId: gameStore.localPlayer.id,
            targetId: peerId,
        });
    }

    whisper(type: string, data: any) {
        if (this.channel)
            this.channel.whisper(type, {
                ...data,
                senderId: gameStore.localPlayer.id,
            });
    }

    sendModelReady() {
        this.broadcast('MODEL_READY', { cap: gameStore.localPlayer.cap });
        // Older pages in the room listen for this one.
        this.whisper('model-ready', { cap: gameStore.localPlayer.cap });
    }

    leaveRoom(roomId: number | string) {
        if (this.channel) {
            this.broadcast('LEFT', {});
            window.Echo.leaveChannel(`room.${roomId}`);
            this.channel = null;
        }
        this.leaveTimers.forEach((t) => clearTimeout(t));
        this.leaveTimers.clear();
        this.roomId = null;
    }
}

export const rtc = new WebRTCService();
