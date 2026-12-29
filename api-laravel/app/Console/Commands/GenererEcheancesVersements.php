<?php

namespace App\Console\Commands;

use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use App\Services\EcheanceVersementService;

class GenererEcheancesVersements extends Command
{
    protected $signature = 'koue:generer-echeances {--date=}';

    protected $description = 'Génère les échéances de versement pour les activités assujetties.';

    public function handle(): int
    {
        $debut = $this->option('date')
            ? CarbonImmutable::parse($this->option('date'), config('app.timezone'))
            : CarbonImmutable::now(config('app.timezone'));
        $resultat = app(EcheanceVersementService::class)->genererPourDate($debut);

        $this->info("Échéances créées : {$resultat['creees']}; déjà présentes : {$resultat['existantes']}; ignorées : {$resultat['ignorees']}.");

        return self::SUCCESS;
    }
}
