<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\Parametre;
use App\Models\ParametrePlateforme;
use App\Models\Activite;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ParametreController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $plateformeId = $request->user()?->plateforme_id;
        if ($plateformeId && !ParametrePlateforme::where('plateforme_id', $plateformeId)->exists()) {
            foreach (Parametre::whereNotIn('cle', ['logo_plateforme', 'nom_entreprise', 'nom_plateforme'])->orderBy('cle')->get() as $parametre) {
                ParametrePlateforme::firstOrCreate(
                    ['plateforme_id' => $plateformeId, 'cle' => $parametre->cle],
                    ['valeur' => $parametre->valeur, 'description' => $parametre->description]
                );
            }
        }
        $parametres = $plateformeId
            ? ParametrePlateforme::where('plateforme_id', $plateformeId)->whereNotIn('cle', ['logo_plateforme', 'nom_entreprise', 'nom_plateforme'])->orderBy('cle')->get()
            : Parametre::whereNotIn('cle', ['logo_plateforme', 'nom_entreprise', 'nom_plateforme'])->orderBy('cle')->get();

        return $this->ok([
            'donnees' => $parametres,
            'activites' => Activite::select('id', 'nom', 'code', 'jours_versement')->orderBy('nom')->get(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $donnees = $request->validate([
            'parametres' => ['required', 'array'],
            'parametres.*.cle' => ['required', 'string', 'max:120'],
            'parametres.*.valeur' => ['nullable', 'string'],
            'parametres.*.description' => ['nullable', 'string'],
            'jours_versement' => ['sometimes', 'array'],
            'jours_versement.*' => ['present', 'array'],
            'jours_versement.*.*' => ['string', Rule::in(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])],
        ]);

        $plateformeId = $request->user()?->plateforme_id;
        DB::transaction(function () use ($donnees, $plateformeId): void {
            foreach ($donnees['parametres'] as $parametre) {
                if ($plateformeId) {
                    ParametrePlateforme::updateOrCreate(
                        ['plateforme_id' => $plateformeId, 'cle' => $parametre['cle']],
                        ['valeur' => $parametre['valeur'] ?? null, 'description' => $parametre['description'] ?? null]
                    );
                } else {
                    Parametre::updateOrCreate(
                        ['cle' => $parametre['cle']],
                        ['valeur' => $parametre['valeur'] ?? null, 'description' => $parametre['description'] ?? null]
                    );
                }
            }

            foreach ($donnees['jours_versement'] ?? [] as $activiteId => $jours) {
                $activite = Activite::whereKey((int) $activiteId)->firstOrFail();
                $activite->update(['jours_versement' => array_values(array_unique($jours))]);
            }
        });

        $this->auditer($request, 'modifier', 'parametres', null, [
            'parametres' => $donnees['parametres'],
            'jours_versement' => $donnees['jours_versement'] ?? [],
        ]);

        $parametres = $plateformeId
            ? ParametrePlateforme::where('plateforme_id', $plateformeId)->whereNotIn('cle', ['logo_plateforme', 'nom_entreprise', 'nom_plateforme'])->orderBy('cle')->get()
            : Parametre::whereNotIn('cle', ['logo_plateforme', 'nom_entreprise', 'nom_plateforme'])->orderBy('cle')->get();

        return $this->ok([
            'donnees' => $parametres,
            'activites' => Activite::select('id', 'nom', 'code', 'jours_versement')->orderBy('nom')->get(),
        ], 'Paramètres mis à jour.');
    }
}
