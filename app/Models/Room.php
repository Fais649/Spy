<?php

namespace App\Models;

use Database\Factories\RoomFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property string|null $ai_device the player whose device runs the AI (see AiDevices; only it writes this)
 * @property string|null $ai_before
 * @property string|null $ai_why
 * @property string $ruleset the mode the room starts with: 'one', 'all' or 'auto'
 * @property int $ai_try
 */
class Room extends Model
{
    /** @use HasFactory<RoomFactory> */
    use HasFactory;

    protected $fillable = [
        'name',
        'slug',
        'code',
        'game',
        'target',
        'ruleset',
        'cards',
    ];

    protected function casts(): array
    {
        return ['game' => 'integer', 'target' => 'integer', 'ai_try' => 'integer', 'cards' => 'boolean'];
    }

    /**
     * @return HasMany<User, Room>
     */
    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
