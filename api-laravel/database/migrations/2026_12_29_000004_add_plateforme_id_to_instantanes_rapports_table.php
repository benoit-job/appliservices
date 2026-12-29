<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('instantanes_rapports', function (Blueprint $table): void {
            $table->foreignId('plateforme_id')->nullable()->after('id')->constrained('plateformes')->nullOnDelete();
            $table->index(['plateforme_id', 'periode_debut', 'periode_fin'], 'instantanes_rapports_plateforme_periode_idx');
        });
    }

    public function down(): void
    {
        Schema::table('instantanes_rapports', function (Blueprint $table): void {
            $table->dropIndex('instantanes_rapports_plateforme_periode_idx');
            $table->dropConstrainedForeignId('plateforme_id');
        });
    }
};
