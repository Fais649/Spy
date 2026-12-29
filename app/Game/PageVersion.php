<?php

namespace App\Game;

/**
 * The number of the newest page. Every open page hears it with its seat (every 10 seconds); one with a lower
 * PAGE_VERSION (GameStore.svelte.ts) asks its player for a reload. Raise both together when old pages must not stay open.
 */
final class PageVersion
{
    public const int NEWEST = 7;
}
