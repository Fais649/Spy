<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A card played in a round (by hand, or a Shield or Mirror that worked by itself: against_id).
 *
 * @property int $id
 * @property int $round_id
 * @property int $hand_card_id
 * @property string $player_id
 * @property string $card
 * @property string|null $target_id
 * @property int $cost
 * @property int|null $against_id
 * @property array<string, mixed>|null $data
 */
class CardPlay extends Model
{
    protected $fillable = ['round_id', 'hand_card_id', 'player_id', 'card', 'target_id', 'cost', 'against_id', 'data'];

    protected function casts(): array
    {
        return ['hand_card_id' => 'integer', 'cost' => 'integer', 'against_id' => 'integer', 'data' => 'array'];
    }
}
