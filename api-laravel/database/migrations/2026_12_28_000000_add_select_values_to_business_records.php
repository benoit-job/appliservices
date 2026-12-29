<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private array $tables = [
        'utilisateurs', 'plateformes', 'types_activites', 'categories_transactions',
        'activites', 'echeances_versements', 'transactions', 'articles_inventaire',
        'mouvements_inventaire', 'notifications',
    ];

    public function up(): void
    {
        foreach ($this->tables as $tableName) {
            if (! Schema::hasTable($tableName) || Schema::hasColumn($tableName, 'select_values')) {
                continue;
            }

            Schema::table($tableName, function (Blueprint $table) {
                $table->json('select_values')->nullable();
            });
        }

        $legacyFields = [
            'utilisateurs' => ['role_id', 'statut'],
            'plateformes' => ['statut'],
            'types_activites' => ['frequence_versement', 'a_versement_recurrent', 'actif'],
            'categories_transactions' => ['type_activite_id', 'nature', 'actif'],
            'activites' => ['type_activite_id', 'gerant_utilisateur_id', 'statut'],
            'echeances_versements' => ['activite_id', 'statut'],
            'transactions' => ['activite_id', 'categorie_id', 'type', 'echeance_id', 'mode_paiement', 'statut_validation'],
            'articles_inventaire' => ['activite_id', 'type_article'],
            'mouvements_inventaire' => ['article_inventaire_id', 'type_mouvement', 'transaction_id'],
            'notifications' => ['type_notification'],
        ];

        foreach ($legacyFields as $tableName => $fields) {
            if (! Schema::hasTable($tableName) || ! Schema::hasColumn($tableName, 'select_values')) {
                continue;
            }

            $columns = ['id', 'select_values', ...$fields];
            DB::table($tableName)->select($columns)->orderBy('id')->chunkById(200, function ($rows) use ($tableName, $fields) {
                foreach ($rows as $row) {
                    $values = (array) ($row->select_values ?? []);
                    foreach ($fields as $field) {
                        $value = $row->{$field} ?? null;
                        if ($value !== null && $value !== '') {
                            $values[$field] = [(string) $value];
                        }
                    }
                    if ($values) {
                        DB::table($tableName)->where('id', $row->id)->update(['select_values' => json_encode($values)]);
                    }
                }
            });
        }
    }

    public function down(): void
    {
        foreach ($this->tables as $tableName) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, 'select_values')) {
                Schema::table($tableName, fn (Blueprint $table) => $table->dropColumn('select_values'));
            }
        }
    }
};
