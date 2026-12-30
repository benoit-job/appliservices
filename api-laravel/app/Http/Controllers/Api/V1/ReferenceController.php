<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\Activite;
use App\Models\CategorieTransaction;
use App\Models\Role;
use App\Models\TypeActivite;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class ReferenceController extends ApiController
{
    public function index(): JsonResponse
    {
        $user = Auth::user();
        $slugs = $user?->role?->permissions?->pluck('slug')->all() ?? [];
        $can = fn (array $required): bool => count(array_intersect($required, $slugs)) > 0;
        $peutVoirActivites = $can([
            'voir-activites', 'gerer-les-activites', 'voir-transactions', 'saisir-des-transactions',
            'gerer-les-transactions', 'valider-des-transactions', 'voir-echeances', 'gerer-les-echeances',
            'voir-inventaire', 'gerer-l-inventaire',
        ]);
        $peutVoirTransactions = $can([
            'voir-transactions', 'saisir-des-transactions', 'gerer-les-transactions', 'valider-des-transactions',
        ]);

        $utilisateurs = User::select('id', 'role_id', 'nom', 'email', 'telephone', 'statut')
            ->where('statut', 'actif')
            ->when($user?->role?->slug === 'gerant', fn ($query) => $query->whereKey($user->id))
            ->orderBy('nom')
            ->get();

        return $this->ok([
            'types_activites' => $can(['voir-types-activites', 'gerer-les-types-d-activites', 'voir-activites', 'gerer-les-activites'])
                ? TypeActivite::where('actif', true)->orderBy('nom')->get() : [],
            'categories_transactions' => $peutVoirTransactions
                ? CategorieTransaction::where('actif', true)->orderBy('nature')->orderBy('nom')->get() : [],
            'activites' => $peutVoirActivites
                ? Activite::select('id', 'type_activite_id', 'nom', 'code', 'montant_versement', 'jours_versement')->orderBy('nom')->get() : [],
            'utilisateurs' => $can(['voir-utilisateurs', 'gerer-les-utilisateurs', 'gerer-les-activites']) ? $utilisateurs : [],
            'roles' => $can(['gerer-les-utilisateurs', 'gerer-les-roles-et-permissions'])
                ? Role::select('id', 'nom', 'slug')->orderBy('nom')->get() : [],
        ]);
    }
}
