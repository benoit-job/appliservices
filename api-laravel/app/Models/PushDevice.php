<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PushDevice extends Model
{
    protected $fillable = ['utilisateur_id', 'expo_push_token', 'plateforme', 'dernier_enregistrement_le'];

    protected function casts(): array
    {
        return ['dernier_enregistrement_le' => 'datetime'];
    }

    public function utilisateur(): BelongsTo
    {
        return $this->belongsTo(User::class, 'utilisateur_id');
    }
}
