<?php

namespace App\Models;

use Database\Factories\RoomFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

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
        'cards',
    ];

    protected function casts(): array
    {
        return ['game' => 'integer', 'target' => 'integer', 'cards' => 'boolean'];
    }

    /**
     * @return HasMany<User, Room>
     */
    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
