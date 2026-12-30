<?php

namespace App\Models;

use App\Models\Traits\Multitenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Budget extends Model
{
    use SoftDeletes, Multitenant;

    protected $fillable = ['plateforme_id', 'activite_id', 'categorie_id', 'compte_comptable_id', 'annee', 'mois', 'montant_prevu', 'libelle'];
    protected $casts = ['montant_prevu' => 'decimal:2', 'annee' => 'integer', 'mois' => 'integer'];

    public function activite(): BelongsTo { return $this->belongsTo(Activite::class); }
    public function categorie(): BelongsTo { return $this->belongsTo(CategorieTransaction::class, 'categorie_id'); }
    public function categories(): BelongsToMany { return $this->belongsToMany(CategorieTransaction::class, 'budget_categorie'); }
    public function compte(): BelongsTo { return $this->belongsTo(CompteComptable::class, 'compte_comptable_id'); }
}
