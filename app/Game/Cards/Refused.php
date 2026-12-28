<?php

namespace App\Game\Cards;

use RuntimeException;

/** A card move the rules do not allow. The code is for the page and the tests, the message for the player. */
final class Refused extends RuntimeException
{
    public function __construct(public readonly string $reason, ?string $message = null)
    {
        parent::__construct($message ?? Words::why($reason));
    }
}
