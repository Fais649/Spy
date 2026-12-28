import './echo'; // Ensures window.Echo is available globally on boot
import { createInertiaApp } from '@inertiajs/svelte';
import AppLayout from '@/layouts/AppLayout.svelte';
import AuthLayout from '@/layouts/AuthLayout.svelte';
import SettingsLayout from '@/layouts/settings/Layout.svelte';
import AppHeaderLayout from '@/layouts/app/AppHeaderLayout.svelte';
import { initializeFlashToast } from '@/lib/flash-toast';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            // The game's own pages bring their whole look (resources/css/spy.css): no header, no sidebar.
            case name === 'Welcome' ||
                name.startsWith('rooms/') ||
                name.startsWith('stats/'):
                return undefined;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppHeaderLayout;
        }
    },
    progress: {
        color: '#111111',
    },
});

// Spy is white only: no dark mode.

// Listen for flash toast data from the server...
initializeFlashToast();
