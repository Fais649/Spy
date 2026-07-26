import { ai, type ModelLoadProgress } from '@/services/AiEngine';
import { rtc } from '@/services/WebRTCService';

export interface Player {
    id: string;
    name: string;
    isHost: boolean;
    score: number;
    modelReady: boolean;
}

export interface Answer {
    id: string;
    text: string;
    authorId: string;
}

export type GamePhase = 'LOBBY' | 'QUESTION' | 'ANSWERING' | 'REVEAL' | 'GUESSING' | 'ROUND_RESULT' | 'GAME_OVER';

export class GameEngine {
    players = $state<Player[]>([]);
    phase = $state<GamePhase>('LOBBY');
    roomId = $state<number | string>('');
    askerId = $state<string | null>(null);
    currentQuestion = $state<string | null>(null);
    roundTimer = $state<number>(60);
    roundNumber = $state<number>(0);
    answers = $state<Answer[]>([]);
    shuffledAnswers = $state<Answer[]>([]);
    chosenAnswerId = $state<string | null>(null);
    winnerId = $state<string | null>(null);
    aiAnswerId = $state<string | null>(null);
    guessResult = $state<'correct' | 'wrong' | null>(null);
    private receivedAcks = new Set<string>();

    localPlayer = $state<Player>({
        id: window.__GUEST_ID__ || 'usr_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        name: localStorage.getItem('displayName') || '',
        isHost: false,
        score: 0,
        modelReady: false,
    });

    modelLoadProgress = $state<number>(0);
    modelLoadMessage = $state<string>('');
    modelError = $state<string | null>(null);

    private timerInterval: ReturnType<typeof setInterval> | null = null;

    initRoom(roomId: number | string, isCreator: boolean) {
        this.roomId = roomId;
        this.localPlayer.isHost = isCreator;
        if (!this.players.some((p) => p.id === this.localPlayer.id)) {
            this.players.push(this.localPlayer);
        }
    }

    async startModelLoad(): Promise<void> {
        console.log('[GameStore] startModelLoad, ai.status:', ai.status);
        if (ai.status === 'ready') {
            console.log('[GameStore] model already ready, setting localPlayer.modelReady');
            this.localPlayer.modelReady = true;
            this.modelLoadProgress = 1;
            rtc.sendModelReady();
            return;
        }

        if (ai.status === 'loading') {
            console.log('[GameStore] model already loading, waiting');
            return;
        }

        ai.setProgressCallback((p: ModelLoadProgress) => {
            this.modelLoadProgress = p.progress;
            this.modelLoadMessage = p.message;
            if (p.status === 'ready') {
                console.log('[GameStore] model ready! Broadcasting MODEL_READY');
                this.localPlayer.modelReady = true;
                this.modelError = null;
                rtc.sendModelReady();
            } else if (p.status === 'error') {
                console.error('[GameStore] model error:', p.message);
                this.modelError = p.message;
            }
        });

        try {
            console.log('[GameStore] calling ai.initModel()');
            await ai.initModel();
            console.log('[GameStore] ai.initModel() completed');
        } catch (e) {
            console.error('[GameStore] ai.initModel() threw:', e);
        }
    }

    addPlayer(player: Player) {
        if (!this.players.some((p) => p.id === player.id)) {
            this.players.push({ ...player });
        }
    }

    removePlayer(playerId: string) {
        const wasHost = this.players.find((p) => p.id === playerId)?.isHost ?? false;
        this.players = this.players.filter((p) => p.id !== playerId);

        if (wasHost && this.players.length > 0) {
            const modelReady = this.players.filter((p) => p.modelReady);
            const nextHost = modelReady.length > 0 ? modelReady[0] : this.players[0];
            nextHost.isHost = true;
            if (nextHost.id === this.localPlayer.id) {
                this.localPlayer.isHost = true;
            }
        }
    }

    private selectAsker() {
        if (this.players.length === 0) {
            this.askerId = null;
            return;
        }

        const sortedPlayers = [...this.players].sort((a, b) => a.id.localeCompare(b.id));
        const currentIndex = sortedPlayers.findIndex(p => p.id === this.askerId);
        const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % sortedPlayers.length;

        this.askerId = sortedPlayers[nextIndex].id;
    }

    private getAiGeneratorId(): string | null {
        const modelReady = this.players.filter((p) => p.modelReady);
        const nonAskers = modelReady.filter((p) => p.id !== this.askerId);
        if (nonAskers.length > 0) {
            nonAskers.sort((a, b) => a.id.localeCompare(b.id));
            return nonAskers[0].id;
        }
        if (modelReady.length > 0) {
            return modelReady[0].id;
        }
        return null;
    }

    private async generateAiAnswer(question: string) {
        if (this.localPlayer.id !== this.getAiGeneratorId()) return;
        try {
            const text = await ai.generateAnswer(question);
            const id = crypto.randomUUID();
            this.answers.push({ id, text, authorId: 'AI' });
            this.aiAnswerId = id;
            rtc.broadcast('AI_ANSWER', { id, text });
            this.checkAnswerCompletion();
        } catch (err) {
            console.error('[GameStore] generateAiAnswer failed:', err);
            const id = crypto.randomUUID();
            this.answers.push({ id, text: '(AI failed to answer)', authorId: 'AI' });
            this.aiAnswerId = id;
            rtc.broadcast('AI_ANSWER', { id, text: '(AI failed to answer)' });
            this.checkAnswerCompletion();
        }
    }

    private startTimer(durationSeconds: number = 60) {
        this.stopTimer();
        const endTime = Date.now() + durationSeconds * 1000;
        this.roundTimer = durationSeconds;

        this.timerInterval = setInterval(() => {
            const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
            this.roundTimer = remaining;
            if (remaining <= 0) {
                this.stopTimer();
                this.endAnsweringPhase();
            }
        }, 250);
    }

    private startWithEndTime(endTime: number) {
        this.stopTimer();

        this.timerInterval = setInterval(() => {
            const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
            this.roundTimer = remaining;

            if (remaining <= 0) {
                this.stopTimer();
                this.endAnsweringPhase();
            }
        }, 250);
    }

    private trackPeerReadyForTimer(senderId: string) {
        this.receivedAcks.add(senderId);
        const expectedPeersCount = this.players.length - 1;
        if (this.receivedAcks.size >= expectedPeersCount) {
            this.receivedAcks.clear();
            const duration = 60;
            const endTime = Date.now() + duration * 1000;
            this.startWithEndTime(endTime);
            rtc.broadcast('START_TIMER', { endTime });
        }
    }


    private stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    private checkAnswerCompletion() {
        const humanCount = this.players.filter((p) => p.id !== this.askerId).length;
        const expected = humanCount + 1;
        if (this.answers.length >= expected && this.phase === 'ANSWERING') {
            this.endAnsweringPhase();
        }
    }

    private endAnsweringPhase() {
        if (this.phase !== 'ANSWERING') return;
        this.stopTimer();
        this.shuffledAnswers = [...this.answers].sort(() => Math.random() - 0.5);
        this.phase = 'REVEAL';
        rtc.broadcast('END_ANSWERING', { answers: this.answers });
        setTimeout(() => {
            if (this.phase === 'REVEAL') {
                this.phase = 'GUESSING';
                rtc.broadcast('START_GUESSING', {});
            }
        }, 5000);
    }

    private scheduleGuessing() {
        setTimeout(() => {
            if (this.phase === 'REVEAL') {
                this.phase = 'GUESSING';
            }
        }, 5000);
    }

    handlePeerMessage(payload: { type: string; data: any; senderId: string }) {
        switch (payload.type) {
            case 'SYNC_PLAYER':
                this.addPlayer(payload.data);
                break;

            case 'SYNC_STATE':
                this.phase = payload.data.phase;
                this.askerId = payload.data.askerId;
                this.currentQuestion = payload.data.currentQuestion;
                this.roundTimer = payload.data.roundTimer;
                this.roundNumber = payload.data.roundNumber ?? this.roundNumber;
                this.shuffledAnswers = payload.data.shuffledAnswers || [];
                this.players = payload.data.players || [];
                break;

            case 'MODEL_READY': {
                const p = this.players.find((pl) => pl.id === payload.senderId);
                if (p) p.modelReady = true;
                break;
            }

            case 'START_GAME':
                this.startNewRound();
                break;

            case 'PREPARE_QUESTION':
                this.currentQuestion = payload.data.question;
                this.answers = [];
                this.shuffledAnswers = [];
                this.chosenAnswerId = null;
                this.winnerId = null;
                this.guessResult = null;
                this.aiAnswerId = null;
                this.phase = 'ANSWERING';
                this.generateAiAnswer(payload.data.question);
                rtc.sendToPeer(payload.senderId, 'QUESTION_RECEIVED', {});
                break;

            case 'QUESTION_RECEIVED':
                this.trackPeerReadyForTimer(payload.senderId);
                break;

            case 'START_TIMER':
                this.startWithEndTime(payload.data.endTime);
                break;


            case 'SUBMIT_ANSWER':
                if (!this.answers.some((a) => a.authorId === payload.senderId)) {
                    this.answers.push({
                        id: crypto.randomUUID(),
                        text: payload.data.text,
                        authorId: payload.senderId,
                    });
                    this.checkAnswerCompletion();
                }
                break;

            case 'AI_ANSWER':
                if (!this.answers.some((a) => a.authorId === 'AI')) {
                    this.answers.push({
                        id: payload.data.id,
                        text: payload.data.text,
                        authorId: 'AI',
                    });
                    this.aiAnswerId = payload.data.id;
                    this.checkAnswerCompletion();
                }
                break;

            case 'END_ANSWERING':
                if (this.phase === 'ANSWERING') {
                    this.stopTimer();
                    this.answers = payload.data.answers || this.answers;
                    this.shuffledAnswers = [...this.answers].sort(() => Math.random() - 0.5);
                    this.phase = 'REVEAL';
                    this.scheduleGuessing();
                }
                break;

            case 'START_GUESSING':
                if (this.phase === 'REVEAL') {
                    this.phase = 'GUESSING';
                }
                break;

            case 'GUESS':
                this.chosenAnswerId = payload.data.chosenAnswerId;
                this.resolveRound();
                break;

            case 'NEXT_ROUND':
                this.startNewRound();
                break;

            case 'GAME_OVER':
                this.phase = 'GAME_OVER';
                break;

            case 'NEW_GAME':
                this.players.forEach((p) => { p.score = 0; });
                this.localPlayer.score = 0;
                this.roundNumber = 0;
                this.phase = 'LOBBY';
                this.currentQuestion = null;
                this.answers = [];
                this.shuffledAnswers = [];
                this.chosenAnswerId = null;
                this.winnerId = null;
                this.guessResult = null;
                this.aiAnswerId = null;
                break;
        }
    }

    get allPlayersReady(): boolean {
        return this.players.length > 0 && this.players.every((p) => p.modelReady);
    }

    startNewRound() {
        this.roundNumber++;
        this.answers = [];
        this.shuffledAnswers = [];
        this.chosenAnswerId = null;
        this.winnerId = null;
        this.guessResult = null;
        this.aiAnswerId = null;
        this.currentQuestion = null;
        this.selectAsker();
        this.phase = 'QUESTION';
    }

    submitQuestion(text: string) {
        if (!text.trim()) return;
        this.currentQuestion = text;
        this.answers = [];
        this.shuffledAnswers = [];
        this.chosenAnswerId = null;
        this.winnerId = null;
        this.guessResult = null;
        this.aiAnswerId = null;
        this.phase = 'ANSWERING';

        rtc.broadcast('PREPARE_QUESTION', { question: text });
        this.generateAiAnswer(text);

        if (this.players.length <= 1) {
            const endTime = Date.now() + 60 * 1000;
            this.startWithEndTime(endTime);
        }
    }

    submitAnswer(text: string) {
        if (!text.trim()) return;
        this.answers.push({
            id: crypto.randomUUID(),
            text,
            authorId: this.localPlayer.id,
        });
        rtc.broadcast('SUBMIT_ANSWER', { text });
        this.checkAnswerCompletion();
    }

    guessAnswer(answerId: string) {
        if (this.localPlayer.id !== this.askerId) return;
        this.chosenAnswerId = answerId;
        rtc.broadcast('GUESS', { chosenAnswerId: answerId });
        this.resolveRound();
    }

    private resolveRound() {
        const chosen = this.answers.find((a) => a.id === this.chosenAnswerId);
        if (!chosen) {
            this.phase = 'ROUND_RESULT';
            return;
        }

        if (chosen.authorId === 'AI') {
            this.winnerId = this.askerId;
            this.guessResult = 'correct';
            const asker = this.players.find((p) => p.id === this.askerId);
            if (asker) asker.score++;
        } else {
            this.winnerId = chosen.authorId;
            this.guessResult = 'wrong';
            const player = this.players.find((p) => p.id === chosen.authorId);
            if (player) player.score++;
        }

        this.phase = 'ROUND_RESULT';
    }

    advanceAfterResult() {
        const hasWinner = this.players.some((p) => p.score >= 5);
        if (hasWinner) {
            this.phase = 'GAME_OVER';
            rtc.broadcast('GAME_OVER', {});
        } else {
            this.startNewRound();
            rtc.broadcast('NEXT_ROUND', {});
        }
    }

    newGame() {
        this.players.forEach((p) => { p.score = 0; });
        this.localPlayer.score = 0;
        this.roundNumber = 0;
        this.phase = 'LOBBY';
        this.currentQuestion = null;
        this.answers = [];
        this.shuffledAnswers = [];
        this.chosenAnswerId = null;
        this.winnerId = null;
        this.guessResult = null;
        this.aiAnswerId = null;
        rtc.broadcast('NEW_GAME', {});
    }

    getSnapshot() {
        return {
            phase: this.phase,
            askerId: this.askerId,
            currentQuestion: this.currentQuestion,
            roundTimer: this.roundTimer,
            roundNumber: this.roundNumber,
            shuffledAnswers: this.shuffledAnswers,
            players: $state.snapshot(this.players),
        };
    }
}

export const game = new GameEngine();
