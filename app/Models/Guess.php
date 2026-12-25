<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One player's guess which answer is the AI's.
 *
 * @property int $id
 * @property int $round_id
 * @property string $voter_id
 * @property int $answer_id
 */
class Guess extends Model
{
    protected $fillable = ['round_id', 'voter_id', 'answer_id'];
}
