<?php

namespace App\Providers;

use App\Game\Guest;
use Carbon\CarbonImmutable;
use Illuminate\Auth\GenericUser;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        $this->configureBroadcastingGuests();
        $this->configureRateLimits();
    }

    /**
     * Per client address and per kind: new rooms and the game's calls count separately (the plain
     * throttle:N,1 middleware shares one counter for all routes, so a played game blocked new rooms).
     */
    protected function configureRateLimits(): void
    {
        RateLimiter::for('rooms', fn (Request $request) => Limit::perMinute(20)->by('rooms|'.$request->ip()));
        // A whole party often shares one address (home wifi): eight players polling every few seconds fit easily.
        // The analytics password: 5 tries a minute and 20 an hour per address.
        RateLimiter::for('stats-login', fn (Request $request) => [
            Limit::perMinute(5)->by('stats|'.$request->ip()),
            Limit::perHour(20)->by('stats-h|'.$request->ip()),
        ]);
        // Log lines about loading the AI: a few per device and game.
        RateLimiter::for('ai-load', fn (Request $request) => Limit::perMinute(30)->by('ai-load|'.$request->ip()));
        RateLimiter::for('rounds', fn (Request $request) => Limit::perMinute(1500)->by('rounds|'.$request->ip()));
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }

    /**
     * Configure a guest authentication guard for broadcasting presence channels.
     */
    protected function configureBroadcastingGuests(): void
    {
        Auth::viaRequest('guest', function ($request) {
            // Only a server-signed id (App\Game\Guest) counts; anything else gets a throwaway one.
            $guestId = Guest::id($request) ?? 'guest_'.bin2hex(random_bytes(4));

            // Percent-encoded by the page: a header cannot carry Arabic, and an ü arrives as broken text.
            $displayName = mb_scrub(rawurldecode((string) ($request->header('X-Display-Name') ?? $request->cookie('displayName', 'Guest'))));

            return new GenericUser([
                'id' => $guestId,
                'name' => $displayName,
            ]);
        });
    }
}
