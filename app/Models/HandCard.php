<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A card a player holds (or held) in a game.
 *
 * @property int $id
 * @property int $room_id
 * @property int $game
 * @property string $player_id
 * @property string $card
 * @property string $state 'hand', 'offered' (drawn, the player has yet to choose), 'played' or 'gone'
 * @property int|null $drawn_round_id
 * @property array{round: int, target: string, text: string|null}|null $look Swap: the answer looked at with this card
 */
class HandCard extends Model
{
    protected $fillable = ['room_id', 'game', 'player_id', 'card', 'state', 'drawn_round_id', 'look'];

    protected function casts(): array
    {
        return ['game' => 'integer', 'drawn_round_id' => 'integer', 'look' => 'array'];
    }
}
