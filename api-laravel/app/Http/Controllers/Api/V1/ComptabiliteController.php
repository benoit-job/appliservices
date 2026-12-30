<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\Budget;
use App\Models\CategorieTransaction;
use App\Models\CompteComptable;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ComptabiliteController extends ApiController
{
    protected function plateformeId(Request $request): ?int
    {
        $user = $request->user();
        return $user?->est_compte_entreprise ? $request->integer('plateforme_id') ?: null : $user?->plateforme_id;
    }

    private function comptes(Request $request): Builder
    {
        return CompteComptable::query()->when($this->plateformeId($request), fn ($q, $id) => $q->where('plateforme_id', $id));
    }

    public function plan(Request $request): JsonResponse
    {
        $comptes = $this->comptes($request)->with(['categories:id,nom,compte_comptable_id'])->withCount('categories')->orderBy('code')->get();
        foreach ($comptes as $compte) {
            $solde = Transaction::query()->where('statut_validation', 'valide')
                ->whereHas('categorie', fn (Builder $q) => $q->where('compte_comptable_id', $compte->id))
                ->selectRaw("COALESCE(SUM(CASE WHEN type = 'revenu' THEN montant ELSE -montant END), 0) as solde")
                ->value('solde');
            $compte->setAttribute('solde', (float) $solde);
        }
        return $this->ok(['donnees' => $comptes]);
    }

    public function creerCompte(Request $request): JsonResponse
    {
        $plateformeId = $this->plateformeId($request);
        abort_unless($plateformeId, 422, 'Un client doit être sélectionné.');
        $data = $request->validate([
            'code' => ['required', 'string', 'max:30', Rule::unique('comptes_comptables')->where('plateforme_id', $plateformeId)],
            'nom' => ['required', 'string', 'max:150'], 'classe' => ['required', Rule::in(['actif', 'passif', 'capital', 'revenu', 'depense'])],
            'description' => ['nullable', 'string'], 'actif' => ['sometimes', 'boolean'], 'categorie_ids' => ['nullable', 'array'], 'categorie_ids.*' => ['integer', 'distinct'],
        ]);
        $categorieIds = $data['categorie_ids'] ?? [];
        unset($data['categorie_ids']);
        if ($categorieIds && DB::table('categories_transactions')->whereIn('id', $categorieIds)->where('plateforme_id', $plateformeId)->count() !== count($categorieIds)) {
            abort(422, 'Les catégories doivent appartenir au client actif.');
        }
        $compte = CompteComptable::create([...$data, 'plateforme_id' => $plateformeId]);
        if ($categorieIds) CategorieTransaction::query()->whereIn('id', $categorieIds)->update(['compte_comptable_id' => $compte->id]);
        $this->auditer($request, 'creation', 'comptes_comptables', $compte->id);
        return $this->ok(['donnees' => $compte], 'Compte créé.', 201);
    }

    public function modifierCompte(Request $request, CompteComptable $compte): JsonResponse
    {
        $plateformeId = $this->plateformeId($request);
        abort_unless($plateformeId && (int) $compte->plateforme_id === $plateformeId, 404);
        $data = $request->validate([
            'code' => ['required', 'string', 'max:30', Rule::unique('comptes_comptables')->where('plateforme_id', $plateformeId)->ignore($compte->id)],
            'nom' => ['required', 'string', 'max:150'], 'classe' => ['required', Rule::in(['actif', 'passif', 'capital', 'revenu', 'depense'])],
            'description' => ['nullable', 'string'], 'actif' => ['required', 'boolean'], 'categorie_ids' => ['nullable', 'array'], 'categorie_ids.*' => ['integer', 'distinct'],
        ]);
        $categorieIds = $data['categorie_ids'] ?? [];
        unset($data['categorie_ids']);
        if ($categorieIds && DB::table('categories_transactions')->whereIn('id', $categorieIds)->where('plateforme_id', $plateformeId)->count() !== count($categorieIds)) abort(422, 'Les catégories doivent appartenir au client actif.');
        $compte->update($data);
        CategorieTransaction::query()->where('compte_comptable_id', $compte->id)->update(['compte_comptable_id' => null]);
        if ($categorieIds) CategorieTransaction::query()->whereIn('id', $categorieIds)->update(['compte_comptable_id' => $compte->id]);
        return $this->ok(['donnees' => $compte->fresh()], 'Compte mis à jour.');
    }

    public function supprimerCompte(Request $request, CompteComptable $compte): JsonResponse
    {
        abort_unless($this->plateformeId($request) && (int) $compte->plateforme_id === $this->plateformeId($request), 404);
        $compte->delete();
        return $this->ok([], 'Compte supprimé.');
    }

    public function budgets(Request $request): JsonResponse
    {
        $data = $request->validate(['annee' => ['nullable', 'integer', 'min:2000', 'max:2100'], 'mois' => ['nullable', 'integer', 'between:1,12']]);
        $items = Budget::query()->with(['activite:id,nom,code', 'categorie:id,nom', 'categories:id,nom', 'compte:id,code,nom'])
            ->when(isset($data['annee']), fn ($q) => $q->where('annee', $data['annee']))
            ->when(isset($data['mois']), fn ($q) => $q->where('mois', $data['mois']))->orderByDesc('annee')->orderBy('mois')->get();
        $items->each(function (Budget $budget) {
            $categoryIds = $budget->categories->pluck('id');
            $actual = Transaction::query()->where('type', 'decaissement')->whereYear('date_transaction', $budget->annee)
                ->when($budget->mois, fn ($q) => $q->whereMonth('date_transaction', $budget->mois))
                ->when($budget->activite_id, fn ($q) => $q->where('activite_id', $budget->activite_id))
                ->when($categoryIds->isNotEmpty(), fn ($q) => $q->whereIn('categorie_id', $categoryIds))
                ->when($categoryIds->isEmpty() && $budget->categorie_id, fn ($q) => $q->where('categorie_id', $budget->categorie_id))
                ->when($budget->compte_comptable_id, fn ($q) => $q->whereHas('categorie', fn ($c) => $c->where('compte_comptable_id', $budget->compte_comptable_id)))
                ->where('statut_validation', 'valide')->sum('montant');
            $budget->setAttribute('consomme', (float) $actual);
            $budget->setAttribute('solde', (float) $budget->montant_prevu - (float) $actual);
        });
        return $this->ok(['donnees' => $items]);
    }

    public function creerBudget(Request $request): JsonResponse { return $this->sauverBudget($request); }
    public function modifierBudget(Request $request, Budget $budget): JsonResponse
    {
        abort_unless($this->plateformeId($request) && (int) $budget->plateforme_id === $this->plateformeId($request), 404);
        return $this->sauverBudget($request, $budget);
    }
    public function supprimerBudget(Request $request, Budget $budget): JsonResponse
    {
        abort_unless($this->plateformeId($request) && (int) $budget->plateforme_id === $this->plateformeId($request), 404);
        $budget->delete();
        return $this->ok([], 'Budget supprimé.');
    }

    private function sauverBudget(Request $request, ?Budget $budget = null): JsonResponse
    {
        $plateformeId = $this->plateformeId($request);
        abort_unless($plateformeId, 422, 'Un client doit être sélectionné.');
        $data = $request->validate([
            'activite_id' => ['nullable', 'integer', 'exists:activites,id'], 'categorie_id' => ['nullable', 'integer', 'exists:categories_transactions,id'],
            'categorie_ids' => ['nullable', 'array'], 'categorie_ids.*' => ['integer', 'distinct', 'exists:categories_transactions,id'],
            'compte_comptable_id' => ['nullable', 'integer', Rule::exists('comptes_comptables', 'id')->where('plateforme_id', $plateformeId)],
            'annee' => ['required', 'integer', 'min:2000', 'max:2100'], 'mois' => ['nullable', 'integer', 'between:1,12'],
            'montant_prevu' => ['required', 'numeric', 'min:0.01'], 'libelle' => ['nullable', 'string', 'max:180'],
        ]);
        foreach (['activite_id' => 'activites', 'categorie_id' => 'categories_transactions'] as $field => $table) {
            if (!empty($data[$field]) && !DB::table($table)->where('id', $data[$field])->where('plateforme_id', $plateformeId)->exists()) {
                abort(422, 'La sélection doit appartenir au client actif.');
            }
        }
        $categoryIds = $data['categorie_ids'] ?? (empty($data['categorie_id']) ? [] : [$data['categorie_id']]);
        foreach ($categoryIds as $categoryId) {
            if (!DB::table('categories_transactions')->where('id', $categoryId)->where('plateforme_id', $plateformeId)->exists()) {
                abort(422, 'La sélection doit appartenir au client actif.');
            }
        }
        unset($data['categorie_ids']);
        $data['categorie_id'] = $categoryIds[0] ?? null;
        $budget ? $budget->update($data) : $budget = Budget::create([...$data, 'plateforme_id' => $plateformeId]);
        $budget->categories()->sync($categoryIds);
        return $this->ok(['donnees' => $budget->load(['activite:id,nom,code', 'categorie:id,nom', 'categories:id,nom', 'compte:id,code,nom'])], 'Budget enregistré.', $budget->wasRecentlyCreated ? 201 : 200);
    }

    public function rapport(Request $request): JsonResponse
    {
        $data = $request->validate([
            'debut' => ['nullable', 'date'], 'fin' => ['nullable', 'date', 'after_or_equal:debut'],
            'annee' => ['nullable', 'integer', 'min:2000', 'max:2100'], 'mois' => ['nullable', 'integer', 'between:1,12'],
            'activite_id' => ['nullable', 'integer'], 'utilisateur_id' => ['nullable', 'integer'],
        ]);
        $debut = $data['debut'] ?? (isset($data['annee']) ? sprintf('%04d-%02d-01', $data['annee'], $data['mois'] ?? 1) : now()->startOfMonth()->toDateString());
        $fin = $data['fin'] ?? (isset($data['annee']) ? (isset($data['mois']) ? now()->setDate($data['annee'], $data['mois'], 1)->endOfMonth()->toDateString() : sprintf('%04d-12-31', $data['annee'])) : now()->endOfMonth()->toDateString());
        $transactions = Transaction::query()->with(['activite:id,nom,code', 'categorie:id,nom,compte_comptable_id', 'auteur:id,nom'])
            ->whereBetween('date_transaction', [$debut, $fin])->where('statut_validation', 'valide')
            ->when(isset($data['activite_id']), fn ($q) => $q->where('activite_id', $data['activite_id']))
            ->when(isset($data['utilisateur_id']), fn ($q) => $q->where('saisi_par', $data['utilisateur_id']))->get();
        $revenus = (float) $transactions->where('type', 'revenu')->sum('montant');
        $depenses = (float) $transactions->where('type', 'decaissement')->sum('montant');
        $monthly = $transactions->groupBy(fn ($t) => substr((string) $t->date_transaction, 0, 7))->map(fn ($rows, $month) => [
            'periode' => $month, 'revenus' => (float) $rows->where('type', 'revenu')->sum('montant'), 'depenses' => (float) $rows->where('type', 'decaissement')->sum('montant'),
        ])->values();
        $activity = $transactions->groupBy('activite_id')->map(fn ($rows) => [
            'id' => $rows->first()->activite_id, 'nom' => $rows->first()->activite?->nom ?? '—',
            'revenus' => (float) $rows->where('type', 'revenu')->sum('montant'), 'depenses' => (float) $rows->where('type', 'decaissement')->sum('montant'),
        ])->values();
        $users = $transactions->groupBy('saisi_par')->map(fn ($rows) => [
            'id' => $rows->first()->saisi_par, 'nom' => $rows->first()->auteur?->nom ?? '—', 'nombre' => $rows->count(),
            'revenus' => (float) $rows->where('type', 'revenu')->sum('montant'), 'depenses' => (float) $rows->where('type', 'decaissement')->sum('montant'),
        ])->values();
        $accountIds = $transactions->pluck('categorie.compte_comptable_id')->filter()->unique()->values();
        $accountsById = CompteComptable::query()->whereIn('id', $accountIds)->get(['id', 'code', 'nom'])->keyBy('id');
        $accounts = $transactions->groupBy(fn ($transaction) => $transaction->categorie?->compte_comptable_id ?? 0)->map(function ($rows, $accountId) use ($accountsById) {
            $account = $accountsById->get((int) $accountId);
            return [
                'id' => $account?->id, 'code' => $account?->code ?? '—', 'nom' => $account?->nom ?? 'Sans compte',
                'revenus' => (float) $rows->where('type', 'revenu')->sum('montant'), 'depenses' => (float) $rows->where('type', 'decaissement')->sum('montant'),
            ];
        })->values();
        return $this->ok(['donnees' => [
            'periode' => ['debut' => $debut, 'fin' => $fin], 'totaux' => ['revenus' => $revenus, 'depenses' => $depenses, 'resultat' => $revenus - $depenses, 'transactions' => $transactions->count()],
            'mensuel' => $monthly, 'activites' => $activity, 'utilisateurs' => $users, 'comptes' => $accounts,
        ]]);
    }
}
