<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ParametrePlateforme extends Model
{
    protected $table = 'parametres_plateformes';

    protected $fillable = ['plateforme_id', 'cle', 'valeur', 'description'];
}
