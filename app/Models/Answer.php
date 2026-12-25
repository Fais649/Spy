<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property int $round_id
 * @property string $author_id
 * @property string $text
 */
class Answer extends Model
{
    protected $fillable = ['round_id', 'author_id', 'text'];
}
