<?php

namespace Tests\Feature;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class TransactionApprovalAuthorizationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        foreach (['journaux_audit', 'transactions', 'permission_role', 'permissions', 'utilisateurs', 'roles'] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::create('roles', function (Blueprint $table): void {
            $table->id();
            $table->string('nom');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->timestamps();
        });
        Schema::create('permissions', function (Blueprint $table): void {
            $table->id();
            $table->string('nom');
            $table->string('slug')->unique();
            $table->timestamps();
        });
        Schema::create('permission_role', function (Blueprint $table): void {
            $table->foreignId('role_id');
            $table->foreignId('permission_id');
            $table->primary(['role_id', 'permission_id']);
        });
        Schema::create('utilisateurs', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('plateforme_id')->nullable();
            $table->foreignId('role_id')->nullable();
            $table->boolean('est_compte_entreprise')->default(false);
            $table->string('nom');
            $table->string('email')->unique();
            $table->string('mot_de_passe')->nullable();
            $table->string('telephone')->nullable();
            $table->string('avatar_url')->nullable();
            $table->string('statut')->default('actif');
            $table->timestamp('derniere_connexion')->nullable();
            $table->json('select_values')->nullable();
            $table->rememberToken();
            $table->timestamps();
            $table->softDeletes();
        });
        Schema::create('transactions', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('activite_id')->nullable();
            $table->unsignedBigInteger('categorie_id')->nullable();
            $table->string('type');
            $table->decimal('montant', 12, 2);
            $table->unsignedBigInteger('echeance_id')->nullable();
            $table->string('mode_paiement')->default('especes');
            $table->date('date_transaction')->nullable();
            $table->unsignedBigInteger('saisi_par')->nullable();
            $table->string('justificatif_path')->nullable();
            $table->string('statut_validation')->default('valide');
            $table->unsignedBigInteger('valide_par')->nullable();
            $table->timestamp('valide_le')->nullable();
            $table->text('note')->nullable();
            $table->json('select_values')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
        Schema::create('journaux_audit', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('utilisateur_id')->nullable();
            $table->string('action');
            $table->string('entite');
            $table->unsignedBigInteger('entite_id')->nullable();
            $table->json('details')->nullable();
            $table->string('adresse_ip')->nullable();
            $table->string('agent_utilisateur')->nullable();
            $table->timestamps();
        });
    }

    public function test_api_requires_the_role_permission_to_approve_expenses(): void
    {
        $user = $this->userWithPermission(false);
        $transactionId = $this->transaction('decaissement', 'en_attente');

        $this->actingAs($user, 'sanctum')
            ->patchJson("/api/v1/transactions/{$transactionId}/validation", ['statut_validation' => 'valide'])
            ->assertForbidden();

        $this->assertDatabaseHas('transactions', ['id' => $transactionId, 'statut_validation' => 'en_attente']);
    }

    public function test_api_only_approves_or_rejects_pending_expenses(): void
    {
        $user = $this->userWithPermission(true);
        $incomeId = $this->transaction('revenu', 'en_attente');
        $alreadyApprovedId = $this->transaction('decaissement', 'valide');
        $pendingExpenseId = $this->transaction('decaissement', 'en_attente');

        $this->actingAs($user, 'sanctum')
            ->patchJson("/api/v1/transactions/{$incomeId}/validation", ['statut_validation' => 'valide'])
            ->assertStatus(409);
        $this->patchJson("/api/v1/transactions/{$alreadyApprovedId}/validation", ['statut_validation' => 'rejete'])
            ->assertStatus(409);
        $this->patchJson("/api/v1/transactions/{$pendingExpenseId}/validation", ['statut_validation' => 'valide'])
            ->assertOk()
            ->assertJsonPath('donnees.statut_validation', 'valide');

        $this->assertDatabaseHas('transactions', ['id' => $pendingExpenseId, 'statut_validation' => 'valide', 'valide_par' => $user->id]);
    }

    private function userWithPermission(bool $canApprove): User
    {
        $role = Role::create(['nom' => $canApprove ? 'Gestionnaire' : 'Lecteur', 'slug' => $canApprove ? 'gestionnaire' : 'lecteur']);
        if ($canApprove) {
            $permission = Permission::create(['nom' => 'Valider des transactions', 'slug' => 'valider-des-transactions']);
            $role->permissions()->attach($permission->id);
        }
        return User::create([
            'role_id' => $role->id,
            'nom' => 'Test',
            'email' => ($canApprove ? 'approver' : 'viewer').'@example.test',
            'mot_de_passe' => 'secret',
            'statut' => 'actif',
        ]);
    }

    private function transaction(string $type, string $status): int
    {
        return (int) DB::table('transactions')->insertGetId([
            'type' => $type,
            'montant' => 120000,
            'statut_validation' => $status,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
