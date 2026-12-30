<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    protected $fillable = ['utilisateur_id', 'plateforme_id', 'titre', 'message', 'type_notification', 'lu', 'lu_le', 'push_envoye_le', 'select_values'];

    protected $casts = ['lu' => 'boolean', 'lu_le' => 'datetime', 'push_envoye_le' => 'datetime', 'select_values' => 'array'];
}
