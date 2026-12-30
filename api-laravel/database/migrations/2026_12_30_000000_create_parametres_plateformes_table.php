<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('parametres_plateformes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('plateforme_id')->constrained('plateformes')->cascadeOnDelete();
            $table->string('cle', 120);
            $table->text('valeur')->nullable();
            $table->text('description')->nullable();
            $table->timestamps();
            $table->unique(['plateforme_id', 'cle']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('parametres_plateformes');
    }
};
