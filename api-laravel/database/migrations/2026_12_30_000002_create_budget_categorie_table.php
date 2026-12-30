<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('budget_categorie', function (Blueprint $table) {
            $table->foreignId('budget_id')->constrained('budgets')->cascadeOnDelete();
            $table->foreignId('categorie_transaction_id')->constrained('categories_transactions')->cascadeOnDelete();
            $table->primary(['budget_id', 'categorie_transaction_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('budget_categorie');
    }
};
