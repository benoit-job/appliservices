<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('permissions')->where('slug', 'voir-plateformes')->update(['nom' => 'Voir les clients']);
        DB::table('permissions')->where('slug', 'gerer-les-plateformes')->update(['nom' => 'Gérer les clients']);
        DB::table('roles')->where('slug', 'proprietaire')->update(['description' => 'Accès complet au client']);
        DB::table('roles')->where('slug', 'super-admin-plateformes')->update([
            'nom' => 'Super-admin clients',
            'description' => 'Gestion des clients KOUECONSOLIDATED',
        ]);
    }

    public function down(): void
    {
        DB::table('permissions')->where('slug', 'voir-plateformes')->update(['nom' => 'Voir les plateformes']);
        DB::table('permissions')->where('slug', 'gerer-les-plateformes')->update(['nom' => 'Gérer les plateformes']);
        DB::table('roles')->where('slug', 'proprietaire')->update(['description' => 'Accès complet à la plateforme']);
        DB::table('roles')->where('slug', 'super-admin-plateformes')->update([
            'nom' => 'Super-admin plateformes',
            'description' => 'Gestion des plateformes KOUECONSOLIDATED',
        ]);
    }
};
