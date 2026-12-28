<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Text that is not valid UTF-8 cannot be sent on as JSON: stored once, it would break every reply about the round.
 * The pages send JSON, which is always valid; only a request made by hand gets here.
 */
class RefuseBrokenText
{
    /** @param  Closure(Request): (Response)  $next */
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless(mb_check_encoding($request->input(), 'UTF-8'), 422, 'the text is not valid UTF-8');

        return $next($request);
    }
}
