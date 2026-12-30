<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use App\Models\Traits\Multitenant;

class CategorieTransaction extends Model
{
    use SoftDeletes, Multitenant;

    protected $table = 'categories_transactions';

    protected $fillable = ['plateforme_id', 'type_activite_id', 'compte_comptable_id', 'nom', 'nature', 'actif', 'select_values'];

    protected $casts = ['actif' => 'boolean', 'select_values' => 'array'];

    public function typeActivite(): BelongsTo
    {
        return $this->belongsTo(TypeActivite::class);
    }

    public function plateforme(): BelongsTo
    {
        return $this->belongsTo(Plateforme::class);
    }

    public function compteComptable(): BelongsTo
    {
        return $this->belongsTo(CompteComptable::class, 'compte_comptable_id');
    }
}
