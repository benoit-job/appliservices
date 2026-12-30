<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\Activite;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ActiviteController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $query = Activite::with(['typeActivite:id,nom,couleur,icone', 'gerant:id,nom,email'])
            ->withCount(['transactions', 'articlesInventaire'])
            ->latest();

        if ($request->has('plateforme_id')) {
            $query->where('plateforme_id', $request->input('plateforme_id'));
        }

        return $this->ok([
            'donnees' => $query->get(),
        ]);
    }

    public function show(Activite $activite): JsonResponse
    {
        return $this->ok([
            'donnees' => $activite->load(['typeActivite', 'gerant', 'transactions.categorie', 'echeancesVersements', 'articlesInventaire']),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $donnees = $this->valider($request);
        $activite = Activite::create($donnees);
        $this->historiser($request, 'activites', $activite->id, 'creer', null, $activite->toArray());
        $this->auditer($request, 'creer', 'activites', $activite->id, $donnees);

        return $this->ok(['donnees' => $activite->load('typeActivite')], 'Activité créée.', 201);
    }

    public function update(Request $request, Activite $activite): JsonResponse
    {
        $avant = $activite->toArray();
        $donnees = $this->valider($request, $activite->id);
        $activite->update($donnees);
        $apres = $activite->refresh()->toArray();
        $this->historiser($request, 'activites', $activite->id, 'modifier', $avant, $apres);
        $this->auditer($request, 'modifier', 'activites', $activite->id, ['avant' => $avant, 'apres' => $apres]);

        return $this->ok(['donnees' => $activite->load('typeActivite')], 'Activité modifiée.');
    }

    public function destroy(Request $request, Activite $activite): JsonResponse
    {
        $avant = $activite->toArray();
        $activite->delete();
        $this->historiser($request, 'activites', $activite->id, 'supprimer', $avant, null);
        $this->auditer($request, 'supprimer', 'activites', $activite->id, ['avant' => $avant]);

        return $this->ok(message: 'Activité archivée.');
    }

    private function valider(Request $request, ?int $id = null): array
    {
        $this->normaliserSelectsMultiples($request, ['type_activite_id', 'gerant_utilisateur_id', 'statut']);
        return $request->validate([
            'type_activite_id' => ['required', 'exists:types_activites,id'],
            'nom' => ['required', 'string', 'max:255'],
            'code' => ['required', 'string', 'max:30', Rule::unique('activites', 'code')->ignore($id)],
            'gerant_utilisateur_id' => ['nullable', 'exists:utilisateurs,id'],
            'attributs' => ['nullable', 'array'],
            'montant_versement' => ['nullable', 'numeric', 'min:0'],
            'jours_versement' => ['nullable', 'array'],
            'jours_versement.*' => ['string', Rule::in(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])],
            'date_demarrage' => ['nullable', 'date'],
            'statut' => ['required', Rule::in(['actif', 'en_pause', 'cede', 'cloture'])],
            'select_values' => ['nullable', 'array'],
        ]);
    }
}
