<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class EcheanceVersement extends Model
{
    use SoftDeletes;

    protected $table = 'echeances_versements';

    protected $fillable = [
        'activite_id',
        'debut_periode',
        'fin_periode',
        'montant_attendu',
        'montant_paye',
        'statut',
        'select_values',
    ];

    protected $casts = [
        'debut_periode' => 'date',
        'fin_periode' => 'date',
        'montant_attendu' => 'decimal:2',
        'montant_paye' => 'decimal:2',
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
            $query->where(function (Builder $deadlines) use ($ids) {
                $deadlines->whereIn('activite_id', $ids);
                foreach ($ids as $id) {
                    $deadlines->orWhereJsonContains('select_values->activite_id', $id);
                }
            });
        });
    }

    public function activite(): BelongsTo
    {
        return $this->belongsTo(Activite::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class, 'echeance_id');
    }
}
