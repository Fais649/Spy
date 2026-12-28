<?php

namespace App\Logging;

use Illuminate\Log\Logger;
use Monolog\Handler\HandlerInterface;
use Monolog\LogRecord;
use Monolog\Handler\AbstractHandler;

/**
 * Lets through only the lines of AiLoadController (no names, no addresses, at most 30 a minute per address), without
 * their context: errors and everything else stay in the log file.
 */
class OnlyAiLoad
{
    public function __invoke(Logger $logger): void
    {
        $monolog = $logger->getLogger();
        $monolog->setHandlers(array_map(fn (HandlerInterface $handler) => new class($handler) extends AbstractHandler
        {
            public function __construct(private HandlerInterface $to)
            {
                parent::__construct();
            }

            public function handle(LogRecord $record): bool
            {
                if (str_starts_with($record->message, 'ai-load ')) {
                    $this->to->handle($record->with(context: [], extra: []));
                }

                return false;
            }
        }, $monolog->getHandlers()));
    }
}
