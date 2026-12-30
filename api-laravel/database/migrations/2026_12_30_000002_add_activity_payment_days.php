<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('activites', function (Blueprint $table): void {
            $table->json('jours_versement')->nullable()->after('montant_versement');
        });

        DB::table('parametres')->whereIn('cle', ['logo_plateforme', 'nom_entreprise', 'nom_plateforme'])->delete();
        if (Schema::hasTable('parametres_plateformes')) {
            DB::table('parametres_plateformes')->whereIn('cle', ['logo_plateforme', 'nom_entreprise', 'nom_plateforme'])->delete();
        }
    }

    public function down(): void
    {
        Schema::table('activites', function (Blueprint $table): void {
            $table->dropColumn('jours_versement');
        });
    }
};
