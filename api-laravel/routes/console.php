<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('koue:generer-echeances')->dailyAt('06:00')->withoutOverlapping();
Schedule::command('koue:actualiser-alertes')->hourly()->withoutOverlapping();
Schedule::command('koue:generer-rapport-mensuel')->monthlyOn(1, '06:30')->withoutOverlapping();
