<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\Parametre;
use App\Models\ParametrePlateforme;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ParametreController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $plateformeId = $request->user()?->plateforme_id;
        if ($plateformeId && !ParametrePlateforme::where('plateforme_id', $plateformeId)->exists()) {
            foreach (Parametre::orderBy('cle')->get() as $parametre) {
                ParametrePlateforme::firstOrCreate(
                    ['plateforme_id' => $plateformeId, 'cle' => $parametre->cle],
                    ['valeur' => $parametre->valeur, 'description' => $parametre->description]
                );
            }
        }
        $parametres = $plateformeId
            ? ParametrePlateforme::where('plateforme_id', $plateformeId)->orderBy('cle')->get()
            : Parametre::orderBy('cle')->get();

        return $this->ok(['donnees' => $parametres]);
    }

    public function update(Request $request): JsonResponse
    {
        $donnees = $request->validate([
            'parametres' => ['required', 'array'],
            'parametres.*.cle' => ['required', 'string', 'max:120'],
            'parametres.*.valeur' => ['nullable', 'string'],
            'parametres.*.description' => ['nullable', 'string'],
        ]);

        $plateformeId = $request->user()?->plateforme_id;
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

        $this->auditer($request, 'modifier', 'parametres', null, $donnees);

        $parametres = $plateformeId
            ? ParametrePlateforme::where('plateforme_id', $plateformeId)->orderBy('cle')->get()
            : Parametre::orderBy('cle')->get();

        return $this->ok(['donnees' => $parametres], 'Paramètres mis à jour.');
    }
}
