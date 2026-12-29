import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { lettersOf } from '@/spy/letters';

window.Pusher = Pusher;

const tabGuestId = 'usr_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
window.__GUEST_ID__ = tabGuestId;

// A longer name from before the three letters: its first three (the room page asks when there are fewer).
const displayName = lettersOf(localStorage.getItem('displayName')) ?? '';
if (displayName) {
    document.cookie = `displayName=${encodeURIComponent(displayName)}; path=/; max-age=31536000`;
}

export const echo = new Echo({
    broadcaster: 'reverb',
    key: import.meta.env.VITE_REVERB_APP_KEY,
    wsHost: import.meta.env.VITE_REVERB_HOST || 'localhost',
    wsPort: import.meta.env.VITE_REVERB_PORT ?? 8080,
    wssPort: import.meta.env.VITE_REVERB_PORT ?? 8080,
    forceTLS: import.meta.env.VITE_REVERB_SCHEME === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint: '/broadcasting/auth',
    auth: {
        headers: {
            'X-Guest-ID': tabGuestId,
            'X-Display-Name': encodeURIComponent(displayName),
            'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]'))?.content || '',
        },
    },
});

window.Echo = echo;
