<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\EcheanceVersement;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Services\EcheanceVersementService;

class EcheanceVersementController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        app(EcheanceVersementService::class)->actualiserRetards();

        return $this->ok([
            'donnees' => EcheanceVersement::with('activite:id,nom,code,montant_versement,jours_versement')
                ->when($request->filled('activite_id'), fn ($q) => $q->where(fn ($activity) => $activity
                    ->where('activite_id', $request->integer('activite_id'))
                    ->orWhereJsonContains('select_values->activite_id', (string) $request->integer('activite_id'))))
                ->when($request->filled('statut'), fn ($q) => $q->where('statut', $request->string('statut')))
                ->orderByDesc('debut_periode')
                ->paginate($request->integer('par_page', 50)),
        ]);
    }

    public function generer(Request $request): JsonResponse
    {
        $donnees = $request->validate(['debut_periode' => ['nullable', 'date']]);
        $date = isset($donnees['debut_periode'])
            ? CarbonImmutable::parse($donnees['debut_periode'], config('app.timezone'))
            : CarbonImmutable::now(config('app.timezone'));
        $resultat = app(EcheanceVersementService::class)->genererPourDate($date);

        $this->auditer($request, 'generer', 'echeances_versements', null, [
            'date' => $date->toDateString(),
            ...$resultat,
        ]);

        return $this->ok([
            'nombre' => $resultat['creees'],
            'deja_existantes' => $resultat['existantes'],
            'ignorees' => $resultat['ignorees'],
        ], 'Échéances contrôlées.');
    }
}
