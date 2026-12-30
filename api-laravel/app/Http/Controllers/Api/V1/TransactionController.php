<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\EcheanceVersement;
use App\Models\Activite;
use App\Models\Transaction;
use App\Services\EcheanceVersementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class TransactionController extends ApiController
{
    private const SEUIL_VALIDATION_DEPENSE = 100000;

    public function index(Request $request): JsonResponse
    {
        $transactions = Transaction::with(['activite:id,nom,code,jours_versement', 'categorie:id,nom,nature', 'auteur:id,nom'])
            ->when($request->filled('type'), fn ($q) => $q->where('type', $request->string('type')))
            ->when($request->filled('activite_id'), fn ($q) => $q->where(fn ($activity) => $activity
                ->where('activite_id', $request->integer('activite_id'))
                ->orWhereJsonContains('select_values->activite_id', (string) $request->integer('activite_id'))))
            ->when($request->filled('debut'), fn ($q) => $q->whereDate('date_transaction', '>=', $request->date('debut')))
            ->when($request->filled('fin'), fn ($q) => $q->whereDate('date_transaction', '<=', $request->date('fin')))
            ->latest('date_transaction')
            ->paginate($request->integer('par_page', 50));

        return $this->ok(['donnees' => $transactions]);
    }

    public function store(Request $request): JsonResponse
    {
        $operationId = $request->header('Idempotency-Key');
        if ($operationId !== null && ! preg_match('/^[A-Za-z0-9._:-]{8,64}$/', $operationId)) {
            return $this->erreur('Identifiant de synchronisation invalide.', 422, ['idempotency_key' => ['Format invalide.']]);
        }

        if ($operationId !== null) {
            $existing = Transaction::withoutGlobalScopes()->where('client_operation_id', $operationId)->first();
            if ($existing) {
                if ((int) $existing->saisi_par !== (int) $request->user()->id) {
                    return $this->erreur('Cet identifiant de synchronisation est déjà utilisé.', 409);
                }
                return $this->ok(['donnees' => $existing->load(['activite', 'categorie'])], 'Transaction déjà synchronisée.');
            }
        }

        $donnees = $this->validerDonnees($request);
        $donnees['saisi_par'] = $request->user()->id;
        if ($operationId !== null) {
            $donnees['client_operation_id'] = $operationId;
        }

        if ($request->hasFile('justificatif')) {
            $donnees['justificatif_path'] = $request->file('justificatif')->store('justificatifs', 'public');
        }

        if ($donnees['type'] === 'decaissement' && (float) $donnees['montant'] >= self::SEUIL_VALIDATION_DEPENSE) {
            $donnees['statut_validation'] = 'en_attente';
        }

        try {
            $transaction = DB::transaction(fn () => Transaction::create($donnees));
        } catch (QueryException $exception) {
            if ($operationId === null) {
                throw $exception;
            }
            $existing = Transaction::withoutGlobalScopes()->where('client_operation_id', $operationId)->first();
            if (! $existing || (int) $existing->saisi_par !== (int) $request->user()->id) {
                throw $exception;
            }
            return $this->ok(['donnees' => $existing->load(['activite', 'categorie'])], 'Transaction déjà synchronisée.');
        }

        if ($transaction->echeance_id && $transaction->type === 'revenu') {
            $this->recalculerEcheance($transaction->echeance_id);
        }

        $this->historiser($request, 'transactions', $transaction->id, 'creer', null, $transaction->toArray());
        $this->auditer($request, 'creer', 'transactions', $transaction->id, $transaction->toArray());

        return $this->ok(['donnees' => $transaction->load(['activite', 'categorie'])], 'Transaction enregistrée.', 201);
    }

    public function update(Request $request, Transaction $transaction): JsonResponse
    {
        $avant = $transaction->toArray();
        $ancienEcheanceId = $transaction->echeance_id;
        $donnees = $this->validerDonnees($request);
        if ($request->hasFile('justificatif')) {
            $donnees['justificatif_path'] = $request->file('justificatif')->store('justificatifs', 'public');
        }
        if ($transaction->statut_validation === 'en_attente' && $donnees['type'] !== 'decaissement') {
            return $this->erreur('Une dépense en attente ne peut pas être convertie en revenu avant sa validation.', 409);
        }
        if ($donnees['type'] === 'decaissement' && (float) $donnees['montant'] >= self::SEUIL_VALIDATION_DEPENSE) {
            $donnees['statut_validation'] = 'en_attente';
            $donnees['valide_par'] = null;
            $donnees['valide_le'] = null;
        }
        $transaction->update($donnees);

        if ($ancienEcheanceId) {
            $this->recalculerEcheance($ancienEcheanceId);
        }
        if ($transaction->echeance_id) {
            $this->recalculerEcheance($transaction->echeance_id);
        }

        $apres = $transaction->refresh()->toArray();
        $this->historiser($request, 'transactions', $transaction->id, 'modifier', $avant, $apres);
        $this->auditer($request, 'modifier', 'transactions', $transaction->id, ['avant' => $avant, 'apres' => $apres]);

        return $this->ok(['donnees' => $transaction->refresh()->load(['activite', 'categorie'])], 'Transaction modifiée.');
    }

    public function valider(Request $request, Transaction $transaction): JsonResponse
    {
        $roleHasPermission = $request->user()?->role?->permissions()
            ->where('slug', 'valider-des-transactions')
            ->exists() ?? false;
        if (! $roleHasPermission) {
            return $this->erreur('Votre rôle ne peut pas valider les dépenses.', 403);
        }

        if ($transaction->type !== 'decaissement' || $transaction->statut_validation !== 'en_attente') {
            return $this->erreur('Seules les dépenses en attente peuvent être validées ou rejetées.', 409);
        }

        $donnees = $request->validate([
            'statut_validation' => ['required', Rule::in(['valide', 'rejete'])],
        ]);

        $avant = $transaction->toArray();
        $transaction->update([
            'statut_validation' => $donnees['statut_validation'],
            'valide_par' => $request->user()->id,
            'valide_le' => now(),
        ]);

        if ($transaction->type === 'revenu' && $transaction->echeance_id) {
            $this->recalculerEcheance($transaction->echeance_id);
        }

        $apres = $transaction->refresh()->toArray();
        $this->historiser($request, 'transactions', $transaction->id, $donnees['statut_validation'], $avant, $apres);
        $this->auditer($request, $donnees['statut_validation'], 'transactions', $transaction->id, ['avant' => $avant, 'apres' => $apres]);

        return $this->ok(['donnees' => $transaction->refresh()], 'Validation enregistrée.');
    }

    public function destroy(Request $request, Transaction $transaction): JsonResponse
    {
        $avant = $transaction->toArray();
        $echeanceId = $transaction->echeance_id;
        $transaction->delete();
        $this->historiser($request, 'transactions', $transaction->id, 'supprimer', $avant, null);
        if ($echeanceId) {
            $this->recalculerEcheance($echeanceId);
        }
        $this->auditer($request, 'supprimer', 'transactions', $transaction->id, ['avant' => $avant]);

        return $this->ok(message: 'Transaction archivée.');
    }

    private function validerDonnees(Request $request): array
    {
        $this->normaliserSelectsMultiples($request, ['activite_id', 'categorie_id', 'type', 'echeance_id', 'mode_paiement']);
        $user = $request->user();
        $activityIds = collect($request->input('select_values.activite_id', [$request->input('activite_id')]))
            ->filter()->map(fn ($id) => (int) $id)->unique()->values();
        $activiteExiste = Rule::exists('activites', 'id')->where(function ($query) use ($user): void {
            if ($user && ! $user->est_compte_entreprise) {
                $query->where('plateforme_id', $user->plateforme_id);
            }
            $query->whereNull('deleted_at');
        });
        $echeanceExiste = Rule::exists('echeances_versements', 'id')->where(function ($query) use ($activityIds): void {
            $query->whereIn('activite_id', $activityIds->all())->whereNull('deleted_at');
        });

        $donnees = $request->validate([
            'activite_id' => ['required', $activiteExiste],
            'select_values.activite_id.*' => [$activiteExiste],
            'categorie_id' => ['nullable', 'exists:categories_transactions,id'],
            'type' => ['required', Rule::in(['revenu', 'decaissement'])],
            'montant' => ['required', 'numeric', 'min:1'],
            'echeance_id' => ['nullable', $echeanceExiste],
            'mode_paiement' => ['required', Rule::in(['especes', 'mobile_money', 'banque', 'autre'])],
            'date_transaction' => ['required', 'date'],
            'justificatif' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:4096'],
            'note' => ['nullable', 'string'],
            'select_values' => ['nullable', 'array'],
        ]);

        if ($user?->role?->slug === 'gerant') {
            $activityIds = collect($donnees['select_values']['activite_id'] ?? [$donnees['activite_id'] ?? null])
                ->filter()->map(fn ($id) => (int) $id)->unique();
            $allowedCount = Activite::where('gerant_utilisateur_id', $user->id)->whereIn('id', $activityIds)->count();
            if ($activityIds->isEmpty() || $allowedCount !== $activityIds->count()) {
                abort(403, 'Cette activité ne vous est pas attribuée.');
            }

            $deadlineIds = collect($donnees['select_values']['echeance_id'] ?? [$donnees['echeance_id'] ?? null])
                ->filter()->map(fn ($id) => (int) $id)->unique();
            if ($deadlineIds->isNotEmpty() && EcheanceVersement::whereIn('id', $deadlineIds)->count() !== $deadlineIds->count()) {
                abort(403, 'Cette échéance ne vous est pas accessible.');
            }
        }

        return $donnees;
    }

    private function recalculerEcheance(int $echeanceId): void
    {
        $echeance = EcheanceVersement::find($echeanceId);
        if ($echeance) {
            app(EcheanceVersementService::class)->recalculer($echeance);
        }
    }
}
