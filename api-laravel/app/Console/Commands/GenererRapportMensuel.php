<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\V1\RapportController;
use App\Models\InstantaneRapport;
use App\Models\Plateforme;
use Illuminate\Console\Command;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class GenererRapportMensuel extends Command
{
    protected $signature = 'koue:generer-rapport-mensuel';

    protected $description = 'Archive le bilan financier du mois précédent.';

    public function handle(): int
    {
        $debut = Carbon::now()->subMonthNoOverflow()->startOfMonth()->toDateString();
        $fin = Carbon::parse($debut)->endOfMonth()->toDateString();

        $plateformes = Plateforme::query()->pluck('id');
        foreach ($plateformes as $plateformeId) {
            if (InstantaneRapport::where('plateforme_id', $plateformeId)->whereDate('periode_debut', $debut)->whereDate('periode_fin', $fin)->exists()) {
                continue;
            }

            $request = Request::create('/api/v1/rapports/bilan', 'GET', [
                'debut' => $debut,
                'fin' => $fin,
                'plateforme_id' => $plateformeId,
            ]);
            $rapport = app(RapportController::class)->bilan($request)->getData(true)['donnees'];

            InstantaneRapport::create([
                'plateforme_id' => $plateformeId,
                'periode_debut' => $debut,
                'periode_fin' => $fin,
                'donnees' => $rapport,
                'genere_par' => null,
            ]);
            $this->line("Rapport archivé pour la plateforme {$plateformeId}.");
        }

        $this->info("Génération des rapports mensuels terminée : {$debut} au {$fin}.");

        return self::SUCCESS;
    }
}
