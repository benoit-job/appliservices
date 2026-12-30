<?php

namespace App\Models;

use App\Models\Traits\Multitenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class CompteComptable extends Model
{
    use SoftDeletes, Multitenant;

    protected $table = 'comptes_comptables';
    protected $fillable = ['plateforme_id', 'code', 'nom', 'classe', 'description', 'actif'];
    protected $casts = ['actif' => 'boolean'];

    public function categories(): HasMany { return $this->hasMany(CategorieTransaction::class, 'compte_comptable_id'); }
    public function budgets(): HasMany { return $this->hasMany(Budget::class, 'compte_comptable_id'); }
}
