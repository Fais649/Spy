<?php

namespace App\Providers;

use App\Game\Guest;
use Carbon\CarbonImmutable;
use Illuminate\Auth\GenericUser;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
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

            $displayName = $request->header('X-Display-Name') ?? $request->cookie('displayName', 'Guest');

            return new GenericUser([
                'id' => $guestId,
                'name' => $displayName,
            ]);
        });
    }
}
