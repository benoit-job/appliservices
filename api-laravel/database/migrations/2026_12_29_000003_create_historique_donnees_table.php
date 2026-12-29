<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('historique_donnees', function (Blueprint $table): void {
            $table->id();
            $table->string('entite', 100);
            $table->unsignedBigInteger('entite_id');
            $table->string('action', 30);
            $table->foreignId('utilisateur_id')->nullable()->constrained('utilisateurs')->nullOnDelete();
            $table->json('donnees_avant')->nullable();
            $table->json('donnees_apres')->nullable();
            $table->string('adresse_ip', 80)->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['entite', 'entite_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('historique_donnees');
    }
};
