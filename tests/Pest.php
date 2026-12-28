<?php

use App\Game\AiDevices;
use App\Game\Presence;
use App\Models\Room;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind different classes or traits.
|
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

// Card rule tests need the Laravel app only for config/cards.php.
pest()->extend(TestCase::class)->in('Unit/Cards');

/*
|--------------------------------------------------------------------------
| Expectations
|--------------------------------------------------------------------------
|
| When you're writing tests, you often need to check that values meet certain conditions. The
| "expect()" function gives you access to a set of "expectations" methods that you can use
| to assert different things. Of course, you may extend the Expectation API at any time.
|
*/

expect()->extend('toBeOne', function () {
    return $this->toBe(1);
});

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| While Pest is very powerful out-of-the-box, you may have some testing code specific to your
| project that you don't want to repeat in every file. Here you can also expose helpers as
| global functions to help you to reduce the number of lines of code in your test files.
|
*/

/** Only this player's device has the AI, so it has the job (see App\Game\AiDevices). */
function ai_ready(string $player): void
{
    DB::table('ai_devices')->where('player_id', '!=', $player)->delete();
    app(AiDevices::class)->report(Room::latest('id')->firstOrFail(), $player,
        ['page' => "page-$player", 'can' => 'webgpu', 'state' => 'ready', 'model' => 'stand-in']);
}

/** Says who is connected, as Reverb would; null: Reverb does not answer. */
function connected(?array $ids): void
{
    app()->instance(Presence::class, new class($ids) extends Presence
    {
        public function __construct(private ?array $ids) {}

        public function ids(int $roomId): ?array
        {
            return $this->ids;
        }
    });
}
