<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('push_devices')) {
            Schema::create('push_devices', function (Blueprint $table) {
                $table->id();
                $table->foreignId('utilisateur_id')->constrained('utilisateurs')->cascadeOnDelete();
                $table->string('expo_push_token', 180)->unique();
                $table->string('plateforme', 20);
                $table->timestamp('dernier_enregistrement_le')->nullable();
                $table->timestamps();
                $table->index(['utilisateur_id', 'plateforme']);
            });
        } else {
            // Répare une table partielle si MySQL avait créé la table avant de refuser
            // l’index unique trop long lors d’une première tentative de migration.
            $column = collect(Schema::getColumns('push_devices'))->firstWhere('name', 'expo_push_token');
            if (($column['length'] ?? 180) > 180) {
                Schema::table('push_devices', fn (Blueprint $table) => $table->string('expo_push_token', 180)->change());
            }
            if (! Schema::hasIndex('push_devices', 'push_devices_expo_push_token_unique', 'unique')) {
                Schema::table('push_devices', fn (Blueprint $table) => $table->unique('expo_push_token'));
            }
            if (! Schema::hasIndex('push_devices', 'push_devices_utilisateur_id_foreign')) {
                Schema::table('push_devices', fn (Blueprint $table) => $table->foreign('utilisateur_id')->references('id')->on('utilisateurs')->cascadeOnDelete());
            }
            if (! Schema::hasIndex('push_devices', 'push_devices_utilisateur_id_plateforme_index')) {
                Schema::table('push_devices', fn (Blueprint $table) => $table->index(['utilisateur_id', 'plateforme']));
            }
        }

        Schema::table('notifications', function (Blueprint $table) {
            $table->foreignId('plateforme_id')->nullable()->after('utilisateur_id')->constrained('plateformes')->nullOnDelete();
            $table->timestamp('push_envoye_le')->nullable()->after('lu_le');
        });
    }

    public function down(): void
    {
        Schema::table('notifications', function (Blueprint $table) {
            $table->dropConstrainedForeignId('plateforme_id');
            $table->dropColumn('push_envoye_le');
        });
        Schema::dropIfExists('push_devices');
    }
};
