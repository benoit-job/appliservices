<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UtilisateurController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $query = User::with('role:id,nom,slug')->latest();

        if ($request->has('plateforme_id')) {
            $query->where('plateforme_id', $request->input('plateforme_id'));
        }

        return $this->ok([
            'donnees' => $query->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $donnees = $this->valider($request);
        $donnees['mot_de_passe'] = Hash::make($donnees['mot_de_passe']);
        $utilisateur = User::create($donnees);
        $this->auditer($request, 'creer', 'utilisateurs', $utilisateur->id, ['email' => $utilisateur->email]);

        return $this->ok(['donnees' => $utilisateur->load('role')], 'Utilisateur créé.', 201);
    }

    public function update(Request $request, User $utilisateur): JsonResponse
    {
        $donnees = $this->valider($request, $utilisateur->id);
        if (!empty($donnees['mot_de_passe'])) {
            $donnees['mot_de_passe'] = Hash::make($donnees['mot_de_passe']);
        } else {
            unset($donnees['mot_de_passe']);
        }
        $utilisateur->update($donnees);
        $this->auditer($request, 'modifier', 'utilisateurs', $utilisateur->id, ['email' => $utilisateur->email]);

        return $this->ok(['donnees' => $utilisateur->refresh()->load('role')], 'Utilisateur modifié.');
    }

    public function destroy(Request $request, User $utilisateur): JsonResponse
    {
        $supprimeur = $request->user()->loadMissing('role');
        if (! in_array($supprimeur->role?->slug, ['proprietaire', 'super-admin-plateformes'], true)) {
            return $this->erreur('Seuls le Propriétaire et le Super-admin peuvent supprimer un utilisateur.', 403);
        }

        if ((int) $request->user()->id === (int) $utilisateur->id) {
            return $this->erreur('Vous ne pouvez pas supprimer le compte actuellement connecté.', 422);
        }

        DB::transaction(function () use ($utilisateur, $supprimeur): void {
            DB::table('historique_users')->insert([
                'utilisateur_id' => $utilisateur->id,
                'utilisateur_nom' => $utilisateur->nom,
                'utilisateur_email' => $utilisateur->email,
                'donnees_utilisateur' => json_encode($utilisateur->toArray(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                'supprime_par_id' => $supprimeur->id,
                'supprime_par_nom' => $supprimeur->nom,
                'supprime_le' => now(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $utilisateur->tokens()->delete();
            $utilisateur->delete();
        });

        $this->auditer($request, 'supprimer', 'utilisateurs', $utilisateur->id);

        return $this->ok(message: 'Utilisateur supprimé.');
    }

    private function valider(Request $request, ?int $id = null): array
    {
        $this->normaliserSelectsMultiples($request, ['role_id', 'statut']);
        return $request->validate([
            'role_id' => ['nullable', 'exists:roles,id'],
            'nom' => ['required', 'string', 'max:180'],
            'email' => ['required', 'email', 'max:180', Rule::unique('utilisateurs', 'email')->ignore($id)],
            'mot_de_passe' => [$id ? 'nullable' : 'required', 'string', 'min:8'],
            'telephone' => ['nullable', 'string', 'max:40'],
            'avatar_url' => ['nullable', 'string', 'max:255'],
            'statut' => ['required', Rule::in(['actif', 'suspendu', 'desactive'])],
            'select_values' => ['nullable', 'array'],
        ], [
            'mot_de_passe.min' => 'Le mot de passe doit contenir au moins :min caractères.',
        ]);
    }
}
