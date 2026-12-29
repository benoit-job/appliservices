<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('historique_users', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('utilisateur_id')->index();
            $table->string('utilisateur_nom');
            $table->string('utilisateur_email');
            $table->json('donnees_utilisateur');
            $table->foreignId('supprime_par_id')->nullable()->constrained('utilisateurs')->nullOnDelete();
            $table->string('supprime_par_nom');
            $table->timestamp('supprime_le')->useCurrent();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('historique_users');
    }
};
