<?php

namespace App\Console\Commands;

use App\Models\ArticleInventaire;
use App\Models\Notification;
use App\Services\EcheanceVersementService;
use Illuminate\Console\Command;

class ActualiserAlertes extends Command
{
    protected $signature = 'koue:actualiser-alertes';

    protected $description = 'Actualise les retards de versement et génère les alertes de stock bas.';

    public function handle(): int
    {
        $echeancesEnRetard = app(EcheanceVersementService::class)->actualiserRetards();
        foreach ($echeancesEnRetard as $echeance) {
            Notification::firstOrCreate([
                'titre' => 'Retard de versement',
                'message' => "{$echeance->activite?->code} - {$echeance->activite?->nom} : échéance du {$echeance->debut_periode->format('d/m/Y')} au {$echeance->fin_periode->format('d/m/Y')} en retard.",
                'type_notification' => 'retard',
            ]);
        }

        ArticleInventaire::whereNotNull('seuil_alerte')
            ->whereColumn('quantite', '<=', 'seuil_alerte')
            ->with('activite:id,nom,code')
            ->get()
            ->each(function (ArticleInventaire $article) {
                Notification::firstOrCreate([
                    'titre' => 'Stock bas',
                    'message' => "{$article->nom} est sous le seuil dans {$article->activite?->code}.",
                    'type_notification' => 'stock',
                ]);
            });

        $this->info("Alertes de retard actualisées : {$echeancesEnRetard->count()}");

        return self::SUCCESS;
    }
}
