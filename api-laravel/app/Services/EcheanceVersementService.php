<?php

namespace App\Services;

use App\Models\Activite;
use App\Models\EcheanceVersement;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;

class EcheanceVersementService
{
    /**
     * @return array{creees: int, existantes: int, ignorees: int}
     */
    public function genererPourDate(?CarbonImmutable $date = null): array
    {
        $date ??= CarbonImmutable::now(config('app.timezone'));
        $creees = 0;
        $existantes = 0;
        $ignorees = 0;

        Activite::with('typeActivite')
            ->where('statut', 'actif')
            ->where('montant_versement', '>', 0)
            ->whereHas('typeActivite', fn ($query) => $query
                ->where('actif', true)
                ->where('a_versement_recurrent', true)
                ->whereIn('frequence_versement', ['journalier', 'hebdomadaire', 'mensuel']))
            ->each(function (Activite $activite) use ($date, &$creees, &$existantes, &$ignorees): void {
                $type = $activite->typeActivite;
                [$debut, $fin] = match ($type?->frequence_versement) {
                    'journalier' => [$date->startOfDay(), $date->startOfDay()],
                    'hebdomadaire' => [$date->startOfWeek(CarbonImmutable::MONDAY), $date->endOfWeek(CarbonImmutable::SUNDAY)],
                    'mensuel' => [$date->startOfMonth(), $date->endOfMonth()],
                    default => [null, null],
                };

                if ($debut === null || $fin === null) {
                    $ignorees++;
                    return;
                }

                if ($activite->date_demarrage && $activite->date_demarrage->gt($date)) {
                    $ignorees++;
                    return;
                }

                $attributes = [
                    'activite_id' => $activite->id,
                    'debut_periode' => $debut->toDateString(),
                    'fin_periode' => $fin->toDateString(),
                ];
                $existing = EcheanceVersement::where('activite_id', $activite->id)
                    ->whereDate('debut_periode', $debut->toDateString())
                    ->whereDate('fin_periode', $fin->toDateString())
                    ->first();
                if ($existing) {
                    $existantes++;
                    return;
                }

                try {
                    EcheanceVersement::create([
                        ...$attributes,
                        'montant_attendu' => $activite->montant_versement,
                        'montant_paye' => 0,
                        'statut' => 'a_venir',
                    ]);
                    $creees++;
                } catch (QueryException $exception) {
                    $createdByAnotherRun = EcheanceVersement::where('activite_id', $activite->id)
                        ->whereDate('debut_periode', $debut->toDateString())
                        ->whereDate('fin_periode', $fin->toDateString())
                        ->exists();
                    if (! $createdByAnotherRun) {
                        throw $exception;
                    }
                    $existantes++;
                }
            });

        return compact('creees', 'existantes', 'ignorees');
    }

    public function recalculer(EcheanceVersement $echeance): EcheanceVersement
    {
        $echeance->refresh();
        $montantPaye = (float) $echeance->transactions()
            ->where('type', 'revenu')
            ->where('statut_validation', 'valide')
            ->sum('montant');
        $montantAttendu = (float) $echeance->montant_attendu;
        $periodeTerminee = $echeance->fin_periode->toDateString() < CarbonImmutable::now(config('app.timezone'))->toDateString();

        $statut = match (true) {
            $montantPaye >= $montantAttendu && $montantAttendu > 0 => 'paye',
            $montantPaye > 0 => 'partiel',
            $periodeTerminee => 'en_retard',
            default => 'a_venir',
        };

        $echeance->update([
            'montant_paye' => $montantPaye,
            'statut' => $statut,
        ]);

        return $echeance->refresh();
    }

    /** @return Collection<int, EcheanceVersement> Échéances échues à notifier, statuts corrigés au besoin. */
    public function actualiserRetards(): Collection
    {
        return EcheanceVersement::where('statut', '!=', 'paye')
            ->whereDate('fin_periode', '<', CarbonImmutable::now(config('app.timezone'))->toDateString())
            ->with('activite:id,nom,code')
            ->get()
            ->each(function (EcheanceVersement $echeance): void {
                $statut = (float) $echeance->montant_paye > 0 ? 'partiel' : 'en_retard';
                if ($echeance->statut !== $statut) {
                    $echeance->update(['statut' => $statut]);
                }
            })
            ->values();
    }
}
