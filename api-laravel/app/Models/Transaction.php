<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Transaction extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'activite_id',
        'categorie_id',
        'type',
        'montant',
        'echeance_id',
        'mode_paiement',
        'date_transaction',
        'saisi_par',
        'justificatif_path',
        'statut_validation',
        'valide_par',
        'valide_le',
        'note',
        'select_values',
        'client_operation_id',
    ];

    protected $casts = [
        'montant' => 'decimal:2',
        'date_transaction' => 'date',
        'valide_le' => 'datetime',
        'select_values' => 'array',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope('plateforme', function (Builder $query): void {
            $user = auth()->user();
            if ($user && ! $user->est_compte_entreprise) {
                $query->whereHas('activite', fn (Builder $activites) => $activites
                    ->where('plateforme_id', $user->plateforme_id));
            }
        });

        static::addGlobalScope('gerant-activites-assignees', function (Builder $query) {
            $user = auth()->user();
            if (! $user || $user->role?->slug !== 'gerant') {
                return;
            }

            $ids = Activite::query()->where('gerant_utilisateur_id', $user->id)->pluck('id')->map(fn ($id) => (string) $id)->all();
            $query->where(function (Builder $transactions) use ($ids) {
                $transactions->whereIn('activite_id', $ids);
                foreach ($ids as $id) {
                    $transactions->orWhereJsonContains('select_values->activite_id', $id);
                }
            });
        });
    }

    public function activite(): BelongsTo
    {
        return $this->belongsTo(Activite::class);
    }

    public function categorie(): BelongsTo
    {
        return $this->belongsTo(CategorieTransaction::class);
    }

    public function echeance(): BelongsTo
    {
        return $this->belongsTo(EcheanceVersement::class);
    }

    public function auteur(): BelongsTo
    {
        return $this->belongsTo(User::class, 'saisi_par');
    }
}
