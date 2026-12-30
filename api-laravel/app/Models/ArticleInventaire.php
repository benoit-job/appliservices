<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ArticleInventaire extends Model
{
    use SoftDeletes;

    protected $table = 'articles_inventaire';

    protected $fillable = [
        'activite_id',
        'nom',
        'type_article',
        'quantite',
        'unite',
        'valeur_unitaire',
        'seuil_alerte',
        'attributs',
        'select_values',
    ];

    protected $casts = [
        'quantite' => 'decimal:2',
        'valeur_unitaire' => 'decimal:2',
        'seuil_alerte' => 'decimal:2',
        'attributs' => 'array',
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
            $query->where(function (Builder $articles) use ($ids) {
                $articles->whereIn('activite_id', $ids);
                foreach ($ids as $id) {
                    $articles->orWhereJsonContains('select_values->activite_id', $id);
                }
            });
        });
    }

    public function activite(): BelongsTo
    {
        return $this->belongsTo(Activite::class);
    }

    public function mouvements(): HasMany
    {
        return $this->hasMany(MouvementInventaire::class);
    }
}
