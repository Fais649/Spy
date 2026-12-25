import { getGuest } from './api';
import { game as gameStore } from '../stores/GameStore.svelte';

export class WebRTCService {
    private channel: any = null;
    private peers: Map<string, RTCPeerConnection> = new Map();
    private dataChannels: Map<string, RTCDataChannel> = new Map();

    joinSignalingChannel(roomId: number | string) {
        const name = gameStore.localPlayer.name;
        const headers = window.Echo?.options?.auth?.headers;
        if (headers) {
            if (name) headers['X-Display-Name'] = name;
            const guest = getGuest();
            headers['X-Guest-ID'] = guest.id;
            headers['X-Guest-Sig'] = guest.sig;
        }

        this.channel = window.Echo.join(`room.${roomId}`);

        this.channel.here((users: Array<{ id: string; name: string }>) => {
            users.forEach((user, index) => {
                const isHost = index === 0;

                if (user.id === gameStore.localPlayer.id) {
                    gameStore.localPlayer.isHost = isHost;
                }

                gameStore.addPlayer({
                    id: user.id,
                    name: user.name,
                    isHost,
                    score: 0,
                    modelReady: false,
                });

                if (user.id !== gameStore.localPlayer.id) {
                    this.createPeerConnection(user.id, true);
                }
            });
            gameStore.waitForSettingsThenLoad();
        });

        // Sent by the server (RoundController): who guessed (never what), and the closed round.
        this.channel.listen('.guess-made', (e: { round_id: number; voter_id: string }) => gameStore.onGuessMade(e));
        this.channel.listen('.round-closed', (result: any) => gameStore.applyResult(result));

        this.channel.joining((user: { id: string; name: string }) => {
            gameStore.addPlayer({
                id: user.id,
                name: user.name,
                isHost: false,
                score: 0,
                modelReady: false,
            });

            if (gameStore.localPlayer.modelReady) {
                this.whisper('model-ready', {});
            }
        });

        this.channel.leaving((user: { id: string; name: string }) => {
            this.closePeerConnection(user.id);
        });

        this.channel.listenForWhisper('signal', (payload: { senderId: string; targetId: string; signal: any }) => {
            if (payload.targetId === gameStore.localPlayer.id) {
                this.handleIncomingSignal(payload.senderId, payload.signal);
            }
        });

        this.channel.listenForWhisper('model-ready', (payload: { senderId: string }) => {
            gameStore.handlePeerMessage({ type: 'MODEL_READY', data: {}, senderId: payload.senderId });
        });
    }

    async handleIncomingSignal(senderId: string, signal: any) {
        let peerConnection = this.peers.get(senderId);

        if (!peerConnection) {
            peerConnection = this.createPeerConnection(senderId, false);
        }

        try {
            if (signal.offer) {
                await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.offer));
                const answer = await peerConnection.createAnswer();
                await peerConnection.setLocalDescription(answer);

                this.sendSignal(senderId, { answer });
            } else if (signal.answer) {
                await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.answer));
            } else if (signal.candidate) {
                await peerConnection.addIceCandidate(new RTCIceCandidate(signal.candidate));
            }
        } catch (err) {
            console.error('Error handling WebRTC signal from peer:', senderId, err);
        }
    }

    createPeerConnection(targetPeerId: string, isInitiator: boolean): RTCPeerConnection {
        const peerConnection = new RTCPeerConnection({
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
            ],
        });

        this.peers.set(targetPeerId, peerConnection);

        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                this.sendSignal(targetPeerId, { candidate: event.candidate });
            }
        };

        if (isInitiator) {
            const dataChannel = peerConnection.createDataChannel('gameData');
            this.bindDataChannel(targetPeerId, dataChannel);

            peerConnection.createOffer()
                .then((offer) => peerConnection.setLocalDescription(offer))
                .then(() => {
                    this.sendSignal(targetPeerId, { offer: peerConnection.localDescription });
                })
                .catch((err) => console.error('Failed to create offer:', err));
        } else {
            peerConnection.ondatachannel = (event) => {
                this.bindDataChannel(targetPeerId, event.channel);
            };
        }

        return peerConnection;
    }

    private bindDataChannel(peerId: string, dataChannel: RTCDataChannel) {
        this.dataChannels.set(peerId, dataChannel);

        dataChannel.onopen = () => {
            console.log(`WebRTC Data Channel active with peer: ${peerId}`);
            this.sendToPeer(peerId, 'SYNC_PLAYER', gameStore.localPlayer);
            if (gameStore.localPlayer.isHost) this.sendToPeer(peerId, 'SYNC_STATE', gameStore.getSnapshot());
        };

        dataChannel.onmessage = (event) => {
            try {
                const payload = JSON.parse(event.data);
                gameStore.handlePeerMessage(payload);
            } catch (err) {
                console.error('Failed to parse P2P message payload:', err);
            }
        };

        dataChannel.onclose = () => {
            this.closePeerConnection(peerId);
        };
    }

    private sendSignal(targetId: string, signalData: any) {
        if (this.channel) {
            this.channel.whisper('signal', {
                senderId: gameStore.localPlayer.id,
                targetId,
                signal: signalData,
            });
        }
    }

    broadcast(type: string, data: any) {
        const payload = JSON.stringify({ type, data, senderId: gameStore.localPlayer.id });
        this.dataChannels.forEach((dataChannel) => {
            if (dataChannel.readyState === 'open') {
                dataChannel.send(payload);
            }
        });
    }

    whisper(type: string, data: any) {
        if (this.channel) {
            this.channel.whisper(type, { ...data, senderId: gameStore.localPlayer.id });
        }
    }

    sendModelReady() {
        this.whisper('model-ready', {});
        this.broadcast('MODEL_READY', {});
    }

    // Sends message to a SPECIFIC connected peer over WebRTC
    sendToPeer(peerId: string, type: string, data: any) {
        const dataChannel = this.dataChannels.get(peerId);
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ type, data, senderId: gameStore.localPlayer.id }));
        }
    }

    closePeerConnection(peerId: string) {
        const dataChannel = this.dataChannels.get(peerId);
        if (dataChannel) {
            dataChannel.close();
            this.dataChannels.delete(peerId);
        }

        const pc = this.peers.get(peerId);
        if (pc) {
            pc.close();
            this.peers.delete(peerId);
        }

        gameStore.removePlayer(peerId);
    }

    leaveRoom(roomId: number | string) {
        if (this.channel) {
            this.channel.whisper('peer-left', { userId: gameStore.localPlayer.id });
            window.Echo.leaveChannel(`room.${roomId}`);
            this.channel = null;
        }

        this.dataChannels.forEach((dataChannel) => dataChannel.close());
        this.peers.forEach((peerConnection) => peerConnection.close());

        this.dataChannels.clear();
        this.peers.clear();
    }
}

export const rtc = new WebRTCService();
