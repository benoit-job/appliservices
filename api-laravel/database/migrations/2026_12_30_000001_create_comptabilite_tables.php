<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('comptes_comptables', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plateforme_id')->constrained('plateformes')->cascadeOnDelete();
            $table->string('code', 30);
            $table->string('nom', 150);
            $table->enum('classe', ['actif', 'passif', 'capital', 'revenu', 'depense']);
            $table->text('description')->nullable();
            $table->boolean('actif')->default(true);
            $table->timestamps();
            $table->softDeletes();
            $table->unique(['plateforme_id', 'code']);
            $table->index(['plateforme_id', 'classe', 'actif']);
        });

        Schema::table('categories_transactions', function (Blueprint $table) {
            $table->foreignId('compte_comptable_id')->nullable()->after('plateforme_id')
                ->constrained('comptes_comptables')->nullOnDelete();
        });

        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plateforme_id')->constrained('plateformes')->cascadeOnDelete();
            $table->foreignId('activite_id')->nullable()->constrained('activites')->nullOnDelete();
            $table->foreignId('categorie_id')->nullable()->constrained('categories_transactions')->nullOnDelete();
            $table->foreignId('compte_comptable_id')->nullable()->constrained('comptes_comptables')->nullOnDelete();
            $table->unsignedSmallInteger('annee');
            $table->unsignedTinyInteger('mois')->nullable();
            $table->decimal('montant_prevu', 14, 2);
            $table->string('libelle', 180)->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['plateforme_id', 'annee', 'mois']);
        });

        $permissions = [
            'voir-plan-comptable' => 'Voir le plan comptable',
            'gerer-plan-comptable' => 'Gérer le plan comptable',
            'voir-budgets' => 'Voir les budgets',
            'gerer-budgets' => 'Gérer les budgets',
            'voir-rapports-financiers' => 'Voir les rapports financiers',
        ];
        foreach ($permissions as $slug => $nom) {
            DB::table('permissions')->updateOrInsert(['slug' => $slug], [
                'nom' => $nom, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        $ids = DB::table('permissions')->whereIn('slug', array_keys($permissions))->pluck('id', 'slug');
        $parDefaut = [
            'gestionnaire' => array_keys($permissions),
            'auditeur' => ['voir-plan-comptable', 'voir-budgets', 'voir-rapports-financiers'],
            'gerant' => ['voir-budgets', 'voir-rapports-financiers'],
        ];
        foreach (DB::table('roles')->get(['id', 'slug']) as $role) {
            $slugs = in_array($role->slug, ['proprietaire', 'super-admin-plateformes'], true)
                ? array_keys($permissions) : ($parDefaut[$role->slug] ?? []);
            foreach ($slugs as $slug) {
                DB::table('permission_role')->insertOrIgnore(['role_id' => $role->id, 'permission_id' => $ids[$slug]]);
            }
        }
    }

    public function down(): void
    {
        $ids = DB::table('permissions')->whereIn('slug', [
            'voir-plan-comptable', 'gerer-plan-comptable', 'voir-budgets', 'gerer-budgets', 'voir-rapports-financiers',
        ])->pluck('id');
        DB::table('permission_role')->whereIn('permission_id', $ids)->delete();
        DB::table('permissions')->whereIn('id', $ids)->delete();
        Schema::dropIfExists('budgets');
        Schema::table('categories_transactions', fn (Blueprint $table) => $table->dropConstrainedForeignId('compte_comptable_id'));
        Schema::dropIfExists('comptes_comptables');
    }
};
