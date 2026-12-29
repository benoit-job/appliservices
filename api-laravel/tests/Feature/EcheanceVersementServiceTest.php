<?php

namespace Tests\Feature;

use App\Models\Activite;
use App\Models\EcheanceVersement;
use App\Models\TypeActivite;
use App\Services\EcheanceVersementService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class EcheanceVersementServiceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        CarbonImmutable::setTestNow('2026-12-29 10:00:00', 'Africa/Sao_Tome');

        foreach (['transactions', 'echeances_versements', 'activites', 'types_activites'] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::create('types_activites', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('plateforme_id')->nullable();
            $table->string('nom');
            $table->string('slug')->unique();
            $table->boolean('a_versement_recurrent')->default(false);
            $table->string('frequence_versement')->default('aucun');
            $table->json('schema_champs')->nullable();
            $table->string('icone')->nullable();
            $table->string('couleur')->nullable();
            $table->boolean('actif')->default(true);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('activites', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('plateforme_id')->nullable();
            $table->foreignId('type_activite_id')->nullable();
            $table->string('nom');
            $table->string('code')->unique();
            $table->unsignedBigInteger('gerant_utilisateur_id')->nullable();
            $table->json('attributs')->nullable();
            $table->decimal('montant_versement', 12, 2)->default(0);
            $table->date('date_demarrage')->nullable();
            $table->string('statut')->default('actif');
            $table->json('select_values')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('echeances_versements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('activite_id');
            $table->date('debut_periode');
            $table->date('fin_periode');
            $table->decimal('montant_attendu', 12, 2)->default(0);
            $table->decimal('montant_paye', 12, 2)->default(0);
            $table->string('statut')->default('a_venir');
            $table->json('select_values')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unique(['activite_id', 'debut_periode', 'fin_periode']);
        });

        Schema::create('transactions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('activite_id');
            $table->foreignId('echeance_id')->nullable();
            $table->string('type');
            $table->decimal('montant', 12, 2);
            $table->string('statut_validation')->default('valide');
            $table->timestamps();
            $table->softDeletes();
        });
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    public function test_generation_respects_daily_weekly_monthly_and_is_idempotent(): void
    {
        foreach (['journalier', 'hebdomadaire', 'mensuel'] as $frequency) {
            $type = $this->type($frequency, $frequency);
            $this->activity($frequency, $type);
        }
        $futureType = $this->type('futur', 'hebdomadaire');
        $this->activity('futur', $futureType, '2027-01-01');

        $service = app(EcheanceVersementService::class);
        $firstRun = $service->genererPourDate(CarbonImmutable::parse('2026-12-29'));
        $secondRun = $service->genererPourDate(CarbonImmutable::parse('2026-12-29'));

        $this->assertSame(3, $firstRun['creees']);
        $this->assertSame(1, $firstRun['ignorees']);
        $this->assertSame(0, $secondRun['creees']);
        $this->assertSame(3, $secondRun['existantes']);
        $this->assertTrue(EcheanceVersement::whereDate('debut_periode', '2026-12-29')->whereDate('fin_periode', '2026-12-29')->exists());
        $this->assertTrue(EcheanceVersement::whereDate('debut_periode', '2026-12-28')->whereDate('fin_periode', '2027-01-03')->exists());
        $this->assertTrue(EcheanceVersement::whereDate('debut_periode', '2026-12-01')->whereDate('fin_periode', '2026-12-31')->exists());
    }

    public function test_recalculation_counts_only_valid_revenues_and_respects_period_end(): void
    {
        $type = $this->type('versements', 'hebdomadaire');
        $activity = $this->activity('activity', $type);
        $echeance = EcheanceVersement::create([
            'activite_id' => $activity->id,
            'debut_periode' => '2026-12-28',
            'fin_periode' => '2027-01-03',
            'montant_attendu' => 100,
            'montant_paye' => 0,
            'statut' => 'a_venir',
        ]);

        DB::table('transactions')->insert([
            ['activite_id' => $activity->id, 'echeance_id' => $echeance->id, 'type' => 'revenu', 'montant' => 60, 'statut_validation' => 'valide', 'created_at' => now(), 'updated_at' => now()],
            ['activite_id' => $activity->id, 'echeance_id' => $echeance->id, 'type' => 'revenu', 'montant' => 40, 'statut_validation' => 'en_attente', 'created_at' => now(), 'updated_at' => now()],
            ['activite_id' => $activity->id, 'echeance_id' => $echeance->id, 'type' => 'decaissement', 'montant' => 20, 'statut_validation' => 'valide', 'created_at' => now(), 'updated_at' => now()],
        ]);

        $service = app(EcheanceVersementService::class);
        $echeance = $service->recalculer($echeance);
        $this->assertSame('60.00', $echeance->montant_paye);
        $this->assertSame('partiel', $echeance->statut);

        DB::table('transactions')->where('montant', 40)->update(['statut_validation' => 'valide']);
        $echeance = $service->recalculer($echeance);
        $this->assertSame('100.00', $echeance->montant_paye);
        $this->assertSame('paye', $echeance->statut);

        DB::table('transactions')->where('montant', 40)->update(['statut_validation' => 'rejete']);
        DB::table('echeances_versements')->where('id', $echeance->id)->update(['fin_periode' => '2026-12-28']);
        $echeance = $service->recalculer($echeance);
        $this->assertSame('60.00', $echeance->montant_paye);
        $this->assertSame('partiel', $echeance->statut);

        DB::table('transactions')->where('echeance_id', $echeance->id)->update(['statut_validation' => 'rejete']);
        $echeance = $service->recalculer($echeance);
        $this->assertSame('0.00', $echeance->montant_paye);
        $this->assertSame('en_retard', $echeance->statut);
    }

    private function type(string $slug, string $frequency): TypeActivite
    {
        return TypeActivite::create([
            'nom' => ucfirst($slug),
            'slug' => $slug,
            'a_versement_recurrent' => true,
            'frequence_versement' => $frequency,
            'actif' => true,
        ]);
    }

    private function activity(string $code, TypeActivite $type, ?string $startDate = '2026-01-01'): Activite
    {
        return Activite::create([
            'type_activite_id' => $type->id,
            'nom' => ucfirst($code),
            'code' => strtoupper($code),
            'statut' => 'actif',
            'montant_versement' => 100,
            'date_demarrage' => $startDate,
        ]);
    }
}
